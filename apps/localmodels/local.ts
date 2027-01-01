import { type Build, type Computer, engine, engineBuild, type Entry, mended, modelID, type Part, type Piece, preset, readComputer, reader } from './models.ts';

export type Model = { id: string; repo: string; quant: string; size: number; parts: Part[]; context: number; template: boolean; ready: boolean };
export type Message = { role: 'user' | 'assistant'; text: string; thought: string };
export type Found = { id: string; downloads: number; likes: number; gated: boolean; template: string; context: number };

export const ready = volkterm.db.migrate([
  `CREATE TABLE models (id TEXT PRIMARY KEY, repo TEXT NOT NULL, quant TEXT NOT NULL, size INTEGER NOT NULL, parts TEXT NOT NULL,
     context INTEGER NOT NULL, template INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL);
   CREATE TABLE messages (id INTEGER PRIMARY KEY, model TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, thought TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
   CREATE INDEX messages_model ON messages (model, id);`,
]);

export const program = volkterm.program('engine');

export async function measure(): Promise<Computer> {
  known = null;
  return computer();
}

let known: Promise<Computer> | null = null;
export function computer(): Promise<Computer> {
  known ??= volkterm.run('system').then((run) => {
    if (!('output' in run) || run.status !== 0) { throw new Error('output' in run ? run.output.trim() : ''); }
    return readComputer(run.output);
  });
  known.catch(() => { known = null; });
  return known;
}

export async function models(): Promise<Model[]> {
  await ready;
  const rows = await volkterm.db.query('SELECT * FROM models ORDER BY added') as Record<string, any>[];
  return rows.map((row) => ({ ...row, parts: JSON.parse(row.parts), template: row.template === 1, ready: row.ready === 1 }) as Model);
}

const pathOf = (model: { id: string }, part: Part) => `models/${model.id}/${part.path.split('/').pop()}`;

async function hub(path: string): Promise<any> {
  const answer = await volkterm.fetch('https://huggingface.co/api/' + path);
  if (!answer.ok) { throw new Error(`Hugging Face: ${answer.status}`); }
  return answer.json();
}

const fields = ['gated', 'gguf', 'downloads', 'likes'].map((name) => `expand[]=${name}`).join('&');
const found = (row: any): Found => ({
  id: row.id, downloads: row.downloads ?? 0, likes: row.likes ?? 0, gated: Boolean(row.gated), template: row.gguf?.chat_template ?? '', context: row.gguf?.context_length ?? 0,
});

/** `text` is words, a model's name or its address. */
export async function search(text: string): Promise<Found[]> {
  const name = text.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:huggingface\.co|hf\.co)\/([\w.-]+\/[\w.-]+)/)?.[1] ?? (/^[\w.-]+\/[\w.-]+$/.test(text.trim()) ? text.trim() : null);
  if (name) {
    const row = await hub(`models/${name}?${fields}`);
    return row.gguf ? [found(row)] : [];
  }
  const rows = await hub(`models?filter=gguf&sort=${text.trim() ? 'downloads' : 'trendingScore'}&limit=30&${fields}&search=${encodeURIComponent(text.trim())}`);
  // a model that takes no conversation is of no use here
  return rows.filter((row: any) => row.gguf?.chat_template).slice(0, 20).map(found);
}

export const files = async (repo: string): Promise<Entry[]> => hub(`models/${repo}/tree/main?recursive=true`);
export const details = async (repo: string): Promise<Found> => found(await hub(`models/${repo}?${fields}`));

// MARK: - The engine

/** Whether the engine is here in the version this app was made for. */
export const hasEngine = async () => await volkterm.store.get('engine') === engine.version;

export type Step = { step: 'engine' | 'unpack' | 'model'; received: number; total: number };

async function getEngine(onStep: (step: Step) => void, signal: AbortSignal): Promise<void> {
  if (await hasEngine()) { return; }
  const build = engineBuild(await computer());
  if (!build) { throw new Error('no engine'); }
  await volkterm.downloads.get(build.url, 'engine.archive', { sha256: build.sha256, signal, onProgress: (now) => onStep({ step: 'engine', ...now }) });
  onStep({ step: 'unpack', received: 0, total: 0 });
  await program.stop();
  await volkterm.downloads.remove('engine').catch(() => {});
  await volkterm.downloads.makeFolder('engine');
  const run = await volkterm.run('unpack');
  if (!('output' in run) || run.status !== 0) { throw new Error('output' in run ? run.output.trim() : ''); }
  await volkterm.downloads.remove('engine.archive');
  await volkterm.store.set('engine', engine.version);
}

/** Tells the engine which models there are. */
async function writePreset(): Promise<void> {
  const all = (await models()).filter((model) => model.ready);
  const list = all.map((model) => ({ id: model.id, path: pathOf(model, model.parts[0]), context: model.context, template: model.template }));
  await volkterm.downloads.write('models.ini', preset(list, await volkterm.downloads.path()));
  if ((await program.state()).state !== 'running') { return; }
  // read again in place: a restart would cut off an agent at work on another model
  const answer = await program.fetch('/models?reload=1');
  if (!answer.ok) { throw new Error(await answer.text()); }
}

// MARK: - Models

export async function add(repo: Found, build: Build): Promise<string> {
  await ready;
  const taken = await models();
  let id = modelID(build.name);
  const same = taken.find((model) => model.repo === repo.id && model.parts[0].path === build.parts[0].path);
  if (same) { return same.id; }
  if (taken.some((model) => model.id === id)) { id = modelID(repo.id.split('/')[0] + '-' + build.name); }
  const template = mended(repo.template), memory = (await computer()).memory;
  if (template) { await volkterm.downloads.write(`templates/${id}.jinja`, template); }
  const most = repo.context || 65536, context = Math.min(memory && memory < 12e9 ? 16384 : 65536, most);
  await volkterm.db.run('INSERT INTO models (id, repo, quant, size, parts, context, template, added) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, repo.id, build.quant, build.size, JSON.stringify(build.parts), context, template ? 1 : 0, Date.now()]);
  return id;
}

/** Brings what is missing of the engine and the model, from wherever it stopped. */
export async function download(model: Model, onStep: (step: Step) => void, signal: AbortSignal): Promise<void> {
  await getEngine(onStep, signal);
  let before = 0;
  for (const part of model.parts) {
    const path = pathOf(model, part), here = await volkterm.downloads.info(path).catch(() => null);
    if (here?.size !== part.size) {
      const address = `https://huggingface.co/${model.repo}/resolve/main/${part.path.split('/').map(encodeURIComponent).join('/')}`;
      await volkterm.downloads.get(address, path, { sha256: part.sha256, signal, onProgress: (now) => onStep({ step: 'model', received: before + now.received, total: model.size }) });
    }
    before += part.size;
  }
  await volkterm.db.run('UPDATE models SET ready = 1 WHERE id = ?', [model.id]);
  await writePreset();
}

export async function remove(model: Model): Promise<void> {
  await volkterm.db.batch([['DELETE FROM messages WHERE model = ?', [model.id]], ['DELETE FROM models WHERE id = ?', [model.id]]]);
  for (const part of model.parts) { await volkterm.downloads.discard(pathOf(model, part)); }
  // Windows keeps a file the engine has open
  if (model.ready) { await writePreset(); }
  await volkterm.downloads.remove(`models/${model.id}`).catch(() => {});
  await volkterm.downloads.remove(`templates/${model.id}.jinja`).catch(() => {});
}

export async function setContext(model: Model, context: number): Promise<void> {
  await volkterm.db.run('UPDATE models SET context = ? WHERE id = ?', [context, model.id]);
  await writePreset();
}

// MARK: - Talking

export const messages = async (model: string): Promise<Message[]> =>
  await volkterm.db.query('SELECT role, text, thought FROM messages WHERE model = ? ORDER BY id', [model]) as Message[];
export const keep = (model: string, message: Message) =>
  volkterm.db.run('INSERT INTO messages (model, role, text, thought, at) VALUES (?, ?, ?, ?, ?)', [model, message.role, message.text, message.thought, Date.now()]);
export const forget = (model: string) => volkterm.db.run('DELETE FROM messages WHERE model = ?', [model]);

export async function ask(model: string, said: { role: string; text: string }[], think: boolean, onPiece: (piece: Piece) => void, signal?: AbortSignal): Promise<void> {
  let failure = '';
  const read = reader((piece) => { failure ||= piece.error; onPiece(piece); });
  const answer = await program.fetch('/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal, onText: read,
    body: JSON.stringify({ model, stream: true, timings_per_token: true, chat_template_kwargs: { enable_thinking: think }, messages: said.map(({ role, text }) => ({ role, content: text })) }),
  });
  if (!answer.ok) {
    const text = await answer.text();
    let message = text;
    try { message = JSON.parse(text).error?.message ?? text; } catch { /* it is no JSON: shown as it came */ }
    throw new Error(message || `${answer.status}`);
  }
  if (failure) { throw new Error(failure); }
}
