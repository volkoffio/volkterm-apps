import { Engine, type Event } from './engine.ts';
import { common, type File as Part, type Pack, packs, source } from './packs.ts';
import { decoded, listen, type Listening, loudness, rate } from './sound.ts';
import { megabytes, nameOf, percent, speak, t } from './strings.ts';
import { after, clock, joined, languages, packFor, variants } from './text.ts';

type State = 'idle' | 'waking' | 'recording' | 'finishing' | 'reading';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, given: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  for (const [name, value] of Object.entries(given)) { (made as Record<string, unknown>)[name] = value; }
  made.append(...children);
  return made;
}

const store = volkterm.store;
let state: State = 'idle', workspace = '';
let language = '', variant = '', words = '', isAutomatic = false, target = '';
let here = new Set<string>();
let getting: { part: number; stop: AbortController } | null = null;
let engine: Engine | null = null, loaded = '', codes: string[] = [];
let listening: Listening | null = null, begun: Promise<unknown> | null = null, seconds = 0, before = '', cleared = '', mistake = '', part = 0;
let terminals: VolktermSession[] = [];

// MARK: - The page, made once: a redrawn text field would lose its cursor

const languageChoice = el('select', { onchange: () => choose(languageChoice.value) });
const variantChoice = el('select', { onchange: () => { variant = variantChoice.value; void store.set('variant:' + language, variant); } });
const variantLabel = el('label'), languageLabel = el('label');
const record = el('button', { className: 'record', onclick: () => { void (state === 'recording' ? stop() : start()); } });
const status = el('p', { className: 'status' });
status.setAttribute('role', 'status');
const offer = el('section', { className: 'offer' });
const problem = el('div', { className: 'mistake' });
problem.setAttribute('role', 'alert');
const box = el('textarea', { className: 'text', oninput: () => { cleared = ''; keep(); draw(); } });
const terminalChoice = el('select', { onchange: () => { target = terminalChoice.value; void store.set('target', target); } });
const terminalLabel = el('label', { className: 'grow' });
const insert = el('button', { className: 'primary', onclick: () => { void put(); } });
const copy = el('button', { onclick: () => { void navigator.clipboard.writeText(box.value).then(() => { copy.textContent = t.copied; setTimeout(draw, 1500); }, failed); } });
const clear = el('button', { className: 'quiet', onclick: () => { [box.value, cleared] = [cleared, box.value]; keep(); draw(); } });
const automatic = el('input', { type: 'checkbox', onchange: () => { isAutomatic = automatic.checked; void store.set('automatic', isAutomatic); } });
const automaticText = el('span'), enter = el('p', { className: 'muted' });
const picker = el('input', { type: 'file', accept: 'audio/*,video/*', hidden: true, onchange: () => { const file = picker.files?.[0]; picker.value = ''; if (file) { void readFile(file); } } });
const file = el('button', { className: 'quiet', onclick: () => picker.click() });
const hints = el('textarea', { className: 'hints', oninput: () => { words = hints.value; void store.set('words', words); } });
const hintsTitle = el('span'), hintsText = el('p', { className: 'muted' }), settingsTitle = el('summary'), modelsTitle = el('h2'), modelList = el('div');

document.getElementById('app')!.append(
  el('header', { className: 'row' }, languageLabel, variantLabel, el('span', { className: 'grow' }), file, picker),
  offer, el('div', { className: 'stage' }, record, status), problem, box,
  el('div', { className: 'row' }, terminalLabel, insert, copy, clear),
  el('label', {}, automatic, automaticText), enter,
  el('details', {}, settingsTitle, el('label', { className: 'column' }, hintsTitle, hints), hintsText, modelsTitle, modelList),
);

const pack = () => packFor(language, (one) => here.has(one.name));
const isHere = () => { const one = pack(); return one !== null && here.has(one.name); };
const text = (error: unknown) => error instanceof Error ? error.message : String(error);
function failed(error: unknown): void { mistake = `${t.failed}: ${text(error)}`; draw(); }
function keep(): void { void store.set('text', box.value.slice(0, 100000)).catch(() => {}); }

function options(select: HTMLSelectElement, items: [string, string][], chosen: string): void {
  const wanted = JSON.stringify(items);
  if (select.dataset.items !== wanted) { select.dataset.items = wanted; select.replaceChildren(...items.map(([value, title]) => el('option', { value, textContent: title }))); }
  select.value = chosen;
}

function draw(): void {
  const isBusy = state !== 'idle', ready = isHere();
  languageLabel.replaceChildren(t.language, languageChoice);
  variantLabel.replaceChildren(t.variant, variantChoice);
  terminalLabel.replaceChildren(t.into, terminalChoice);
  options(languageChoice, languages.map((code): [string, string] => [code, nameOf(code)]).sort((a, b) => a[1].localeCompare(b[1])), language);
  const forms = loaded === pack()?.name ? variants(language, codes) : [];
  variantLabel.hidden = forms.length < 2;
  if (forms.length > 1) { options(variantChoice, forms.map((code) => [code, nameOf(code)]), forms.includes(variant) ? variant : forms[0]!); }
  languageChoice.disabled = variantChoice.disabled = isBusy || getting !== null;

  offer.hidden = ready;
  if (!ready) {
    const one = pack()!, size = missing(one).reduce((sum, item) => sum + item.size, 0);
    offer.replaceChildren(el('p', {}, here.size ? t.needs : t.welcome), getting
      ? el('div', { className: 'row' }, el('progress', { value: getting.part, max: 1, className: 'grow' }), `${t.getting} ${percent(getting.part)}`, el('button', { onclick: () => getting?.stop.abort() }, t.cancel))
      : el('button', { className: 'primary', onclick: () => { void get(one); } }, t.get(megabytes(size))));
  }
  record.parentElement!.hidden = !ready;
  record.classList.toggle('on', state === 'recording');
  record.disabled = state === 'finishing' || state === 'reading' || state === 'waking';
  record.ariaLabel = record.title = state === 'recording' ? t.stop : t.record;
  status.textContent = { idle: t.hint, waking: t.waking, recording: clock(seconds), finishing: t.finishing, reading: t.reading(percent(part)) }[state];
  problem.hidden = !mistake;
  problem.textContent = mistake;
  box.placeholder = t.place;
  box.ariaLabel = t.place;
  box.readOnly = isBusy;

  options(terminalChoice, terminals.length ? terminals.map((one) => [one.id, `${one.name} · ${one.workspaceName}`]) : [['', t.none]], terminals.find((one) => one.id === target)?.id ?? terminals[0]?.id ?? '');
  terminalChoice.disabled = !terminals.length;
  insert.textContent = t.insert;
  insert.disabled = isBusy || !box.value.trim() || !terminals.length;
  copy.textContent = t.copy;
  copy.disabled = isBusy || !box.value.trim();
  clear.textContent = cleared && !box.value ? t.restore : t.clear;
  clear.disabled = isBusy || !(box.value || cleared);
  automatic.checked = isAutomatic;
  automaticText.textContent = t.auto;
  enter.textContent = t.enter;
  file.textContent = t.file;
  file.title = t.fileHint;
  file.disabled = isBusy || !ready;
  settingsTitle.textContent = t.settings;
  hintsTitle.textContent = t.words;
  hintsText.textContent = t.wordsHint;
  modelsTitle.textContent = t.models;
  const kept = packs.filter((one) => here.has(one.name));
  modelsTitle.hidden = !kept.length;
  modelList.replaceChildren(...kept.map((one) => el('div', { className: 'row' }, el('span', { className: 'grow' }, `${one.languages.map(nameOf).join(', ')} · ${megabytes(one.size)}`),
    el('button', { className: 'quiet', disabled: isBusy, onclick: () => { void remove(one); } }, t.remove))));
}

// MARK: - Models

const missing = (one: Pack): Part[] => [one, ...common].filter((item) => !here.has(item.name));

async function look(): Promise<void> {
  here = new Set((await volkterm.downloads.list()).map((item) => item.name));
}

async function get(one: Pack): Promise<void> {
  const parts = missing(one), total = parts.reduce((sum, item) => sum + item.size, 0), now = { part: 0, stop: new AbortController() };
  getting = now;
  mistake = '';
  draw();
  let done = 0;
  try {
    // the model last: with it here, all is
    for (const item of parts.toReversed()) {
      await volkterm.downloads.get(source + item.name, item.name, { sha256: item.sha256, signal: now.stop.signal, onProgress: ({ received }) => { now.part = (done + received) / total; draw(); } });
      done += item.size;
    }
  } catch (error) { if (!now.stop.signal.aborted) { mistake = `${t.failed}: ${text(error)}`; } }
  getting = null;
  await look();
  draw();
}

async function remove(one: Pack): Promise<void> {
  if (loaded === one.name) { forget(); }
  await volkterm.downloads.remove(one.name).catch(failed);
  await look();
  draw();
}

function choose(code: string): void {
  language = code;
  mistake = '';
  void store.set('language', code);
  void store.get('variant:' + code).then((kept) => { variant = typeof kept === 'string' ? kept : ''; draw(); });
  draw();
}

// MARK: - The recognizer

let settle: ((event: Event) => void) | null = null;

function forget(): void {
  engine?.close();
  [engine, loaded, codes] = [null, '', []];
}

async function unpacked(name: string): Promise<ArrayBuffer> {
  const answer = await fetch(await volkterm.downloads.url(name));
  if (!answer.ok || !answer.body) { throw new Error(name); }
  return new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** The model of the language in a worker; it stays there for the next recording. */
async function wake(): Promise<Engine> {
  const one = pack()!;
  if (engine && loaded === one.name) { return engine; }
  forget();
  const [program, model, voice, paragraphs] = await Promise.all([fetch('tinyasr.wasm').then((answer) => answer.arrayBuffer()), unpacked(one.name), ...common.map((item) => unpacked(item.name))]) as [ArrayBuffer, ArrayBuffer, ArrayBuffer, ArrayBuffer];
  const made = new Engine((event) => hear(made, event));
  const answer = new Promise<Event>((done) => { settle = done; });
  engine = made;
  made.order({ do: 'load', program, model, voice, paragraphs });
  const event = await answer;
  if (event.type !== 'loaded') { forget(); throw new Error(event.type === 'failed' ? event.message : ''); }
  [loaded, codes] = [one.name, event.codes];
  return made;
}

function hear(from: Engine, event: Event): void {
  if (from !== engine) { return; }
  if (event.type === 'live') {
    box.value = after(before, joined(event.words));
    box.scrollTop = box.scrollHeight;
  } else if (event.type === 'progress') {
    part = event.part;
    draw();
  } else if (settle) {
    const done = settle;
    settle = null;
    done(event);
  } else if (event.type === 'failed') {
    void halt(event.message);
  }
}

const code = () => { const forms = variants(language, codes); return forms.includes(variant) ? variant : forms[0] ?? language; };
const context = () => words.split(/[,\n]/).map((word) => word.trim()).filter(Boolean).join(', ');

// MARK: - Recording

async function halt(why: string): Promise<void> {
  const had = listening;
  listening = null;
  state = 'idle';
  mistake = why;
  forget();
  draw();
  await had?.stop();
}

async function start(): Promise<void> {
  if (state !== 'idle' || !isHere()) { return; }
  [state, mistake, seconds, before, cleared] = ['waking', '', 0, box.value, ''];
  draw();
  const waiting: Float32Array[] = [];
  let ready: Engine | null = null;
  try {
    // the microphone first: what is said while the model wakes is not lost
    listening = await listen((sound) => {
      seconds += sound.length / rate;
      record.style.setProperty('--loud', String(loudness(sound)));
      if (state === 'recording') { status.textContent = clock(seconds); }
      if (ready) { ready.order({ do: 'hear', sound }); } else { waiting.push(sound); }
    }, () => { if (state === 'recording') { void stop(t.lost); } });
    state = 'recording';
    draw();
    begun = wake().then((made) => {
      made.order({ do: 'begin', language: code(), hints: context() });
      for (const sound of waiting) { made.order({ do: 'hear', sound }); }
      ready = made;
      draw();
    });
    await begun;
  } catch (error) {
    const name = (error as { name?: string } | null)?.name ?? '';
    // WebKitGTK says the second when there is no microphone
    await halt(name === 'NotAllowedError' ? t.denied : name === 'NotFoundError' || name === 'OverconstrainedError' ? t.missing : `${t.failed}: ${text(error)}`);
  }
}

async function finished(): Promise<string> {
  const event = await new Promise<Event>((done) => { settle = done; });
  if (event.type === 'failed') { throw new Error(event.message); }
  return event.type === 'done' ? joined(event.words) : '';
}

async function stop(why = ''): Promise<void> {
  if (state !== 'recording' || !listening) { return; }
  const had = listening;
  listening = null;
  state = 'finishing';
  draw();
  await had.stop();
  record.style.removeProperty('--loud');
  // what failed there, `start` has told
  try { await begun; } catch { return; }
  if (!engine) { return; }
  try {
    const answer = finished();
    engine.order({ do: 'finish' });
    const said = await answer;
    box.value = after(before, said);
    state = 'idle';
    mistake = why || (said ? '' : t.silent);
    keep();
    draw();
    if (said && isAutomatic && !why) { await put(); } else { box.focus(); }
  } catch (error) { await halt(`${t.failed}: ${text(error)}`); }
}

async function readFile(chosen: globalThis.File): Promise<void> {
  if (state !== 'idle') { return; }
  [state, mistake, part, before, cleared] = ['reading', '', 0, box.value, ''];
  draw();
  try {
    const sound = await decoded(chosen).catch(() => { throw new Error(t.unreadable); });
    const made = await wake(), answer = finished();
    made.order({ do: 'file', language: code(), hints: context(), sound });
    const said = await answer;
    box.value = after(before, said);
    mistake = said ? '' : t.silent;
    state = 'idle';
    keep();
    draw();
  } catch (error) { await halt(text(error)); }
}

// MARK: - Terminals

async function terminalsNow(): Promise<void> {
  const found = await volkterm.sessions.list().catch(() => terminals);
  // those of this workspace first, and an agent before a shell
  terminals = found.toSorted((a, b) => Number(b.workspace === workspace) - Number(a.workspace === workspace) || Number(!!b.status) - Number(!!a.status));
  draw();
}

async function put(): Promise<void> {
  const id = terminalChoice.value, said = box.value;
  if (!id || !said.trim()) { return; }
  try {
    await volkterm.sessions.type(id, said);
    [cleared, box.value, mistake] = [said, '', ''];
    target = id;
    void store.set('target', id);
    keep();
    draw();
    await volkterm.sessions.select(id);
  } catch (error) { failed(error); }
}

// MARK: - Start

volkterm.onUpdate((now) => {
  speak(now.language);
  document.documentElement.style.setProperty('--fg', now.theme.text);
  document.documentElement.style.setProperty('--bg', now.theme.background);
  workspace = now.workspace ?? '';
  if (language) { draw(); }
});

async function open(): Promise<void> {
  const kept = await Promise.all(['language', 'words', 'automatic', 'target', 'text'].map((key) => store.get(key)));
  await look();
  const first = document.documentElement.lang === 'ru' ? 'ru' : navigator.language.split('-')[0]!;
  language = languages.includes(kept[0]) ? kept[0] : languages.includes(first) ? first : 'en';
  words = hints.value = kept[1] ?? '';
  isAutomatic = kept[2] === true;
  target = kept[3] ?? '';
  box.value = kept[4] ?? '';
  variant = await store.get('variant:' + language) ?? '';
  await terminalsNow();
  window.addEventListener('focus', () => { void terminalsNow(); });
  terminalChoice.addEventListener('pointerenter', () => { void terminalsNow(); });
  setInterval(() => { if (!document.hidden && document.activeElement !== terminalChoice) { void terminalsNow(); } }, 5000);
}
window.addEventListener('pagehide', () => { void listening?.stop(); });
if (!('type' in volkterm.sessions)) { document.getElementById('app')!.textContent = t.old; } else { open().catch(failed); }
