import type { Word } from './text.ts';

export type Event =
  | { type: 'loaded'; codes: string[] }
  | { type: 'live'; words: Word[] }
  | { type: 'progress'; part: number }
  | { type: 'done'; words: Word[] }
  | { type: 'failed'; message: string };

type Order =
  | { do: 'load'; program: ArrayBuffer; model: ArrayBuffer; voice: ArrayBuffer; paragraphs: ArrayBuffer }
  | { do: 'begin'; language: string; hints: string }
  | { do: 'hear'; sound: Float32Array }
  | { do: 'finish' }
  | { do: 'file'; language: string; hints: string; sound: Float32Array };

/** Runs in a worker, which gets its text alone: nothing of this file but types is known inside. */
function work(): void {
  const rate = 16000, longest = 10 * 60 * rate;
  let x: any, models = 0, session = 0, mistake = 0;
  let order = { language: '', hints: '' }, committed: Word[] = [], heard: Float32Array[] = [], samples = 0;
  // a short word at the very start is not heard without it
  const silence = () => new Float32Array(0.3 * rate);
  const tell = (event: Event) => self.postMessage(event);

  function put(data: Uint8Array): number {
    const at = x.tinyasr_alloc(data.length);
    new Uint8Array(x.memory.buffer).set(data, at);
    return at;
  }
  function holding<T>(data: Uint8Array, use: (at: number) => T): T {
    const at = put(data);
    try { return use(at); } finally { x.tinyasr_dealloc(at, data.length); }
  }
  const named = <T>(text: string, use: (at: number) => T) => holding(new TextEncoder().encode(text + '\0'), use);
  function read(at: number): string {
    const memory = new Uint8Array(x.memory.buffer), end = memory.indexOf(0, at);
    return new TextDecoder().decode(memory.slice(at, end));
  }
  const given = (made: number): number => { if (!made) { throw new Error(read(mistake)); } return made; };
  const bytes = (sound: Float32Array) => new Uint8Array(sound.buffer, sound.byteOffset, sound.byteLength);

  function take(answer: number): void {
    if (!answer) { return; }
    let open: Word[] | null = null;
    for (const event of JSON.parse(read(answer))) {
      if (event.type === 'commit') { committed.push(...event.words); open = []; }
      if (event.type === 'replace') { committed = event.words; open = []; }
      if (event.type === 'partial') { open = [...event.open, ...event.tail]; }
    }
    if (open) { tell({ type: 'live', words: [...committed, ...open] }); }
  }

  /** The whole recording at once: slower than live, and it hears better. */
  function whole(pieces: Float32Array[], total: number, shown: boolean): Word[] {
    const file = given(named(order.language, (language) => x.tinyasr_file_new(models, language, 0, mistake, 512)));
    const words: Word[] = [];
    const drain = () => { for (let at = x.tinyasr_file_next(file); at; at = x.tinyasr_file_next(file)) { words.push(...JSON.parse(read(at))); } };
    try {
      if (order.hints) { named(order.hints, (hints) => x.tinyasr_file_set_context(file, hints, 0, 0, 0)); }
      let passed = 0;
      for (const piece of pieces) {
        for (let from = 0; from < piece.length; from += 5 * rate) {
          const part = piece.subarray(from, from + 5 * rate);
          holding(bytes(part), (at) => x.tinyasr_file_push(file, at, part.length));
          drain();
          passed += part.length;
          if (shown) { tell({ type: 'progress', part: Math.min(1, passed / total) }); }
        }
      }
      x.tinyasr_file_finish(file);
      drain();
    } finally { x.tinyasr_file_free(file); }
    return words;
  }

  function end(): void {
    if (session) { x.tinyasr_session_free(session); session = 0; }
    committed = []; heard = []; samples = 0;
  }

  const acts: { [K in Order['do']]: (order: Extract<Order, { do: K }>) => void } = {
    load({ program, model, voice, paragraphs }) {
      x = new WebAssembly.Instance(new WebAssembly.Module(program), { env: { now: () => performance.now() / 1000 } }).exports;
      mistake = put(new Uint8Array(512));
      const [asr, vad, par] = [model, voice, paragraphs].map((data) => new Uint8Array(data)) as [Uint8Array, Uint8Array, Uint8Array];
      models = given(holding(asr, (a) => holding(vad, (v) => x.tinyasr_load(a, asr.length, v, vad.length, mistake, 512))));
      given(holding(par, (p) => x.tinyasr_set_para(models, p, par.length, mistake, 512)));
      tell({ type: 'loaded', codes: Array.from({ length: x.tinyasr_lang_count(models) }, (_, i) => read(x.tinyasr_lang(models, i))) });
    },
    begin({ language, hints }) {
      end();
      order = { language, hints };
      session = given(named(language, (at) => x.tinyasr_session_new(models, at, x.tinyasr_clock(), 0, 0, mistake, 512)));
      if (hints) { named(hints, (at) => x.tinyasr_session_set_context(session, at, 0, 0, 0)); }
      acts.hear({ do: 'hear', sound: silence() });
    },
    hear({ sound }) {
      if (!session) { return; }
      samples += sound.length;
      if (samples <= longest) { heard.push(sound); } else { heard = []; }
      take(holding(bytes(sound), (at) => x.tinyasr_session_push(session, at, sound.length)));
    },
    finish() {
      if (!session) { return; }
      take(x.tinyasr_session_finish(session));
      const live = committed, better = samples > 0 && samples <= longest ? whole(heard, samples, false) : [];
      end();
      tell({ type: 'done', words: better.length ? better : live });
    },
    file({ language, hints, sound }) {
      end();
      order = { language, hints };
      tell({ type: 'done', words: whole([silence(), sound], sound.length, true) });
    },
  };

  self.onmessage = ({ data }: MessageEvent<Order>) => {
    try { (acts[data.do] as (order: Order) => void)(data); } catch (error) {
      end();
      tell({ type: 'failed', message: error instanceof Error ? error.message : String(error) });
    }
  };
}

export class Engine {
  private readonly worker: Worker;
  constructor(onEvent: (event: Event) => void) {
    const source = URL.createObjectURL(new Blob([`(${work})()`], { type: 'text/javascript' }));
    this.worker = new Worker(source);
    this.worker.onmessage = ({ data }) => onEvent(data);
    this.worker.onerror = (error) => onEvent({ type: 'failed', message: error.message || 'worker' });
  }
  order(order: Order): void {
    const moved = Object.values(order).flatMap((value): Transferable[] => value instanceof ArrayBuffer ? [value] : value instanceof Float32Array ? [value.buffer as ArrayBuffer] : []);
    this.worker.postMessage(order, moved);
  }
  close(): void { this.worker.terminate(); }
}
