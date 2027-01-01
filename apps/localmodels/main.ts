import * as local from './local.ts';
import { best, blocks, builds, type Build, engineBuild, fit } from './models.ts';
import { count, gb, speak, t, time } from './strings.ts';

type Child = Node | string | null | false;
type Attributes = { class?: string; title?: string; disabled?: boolean; onclick?: () => void; [name: string]: unknown };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, given: Attributes = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  for (const [name, value] of Object.entries(given)) {
    if (name === 'class') { made.className = String(value); } else { (made as Record<string, unknown>)[name] = value; }
  }
  made.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return made;
}

type Working = { step: local.Step | null; from: number; since: number; stop: AbortController };
type Tab = 'mine' | 'find' | 'engine';

/** Known to run, from small to large; the first that fits is a good start. */
const suggested = ['unsloth/Qwen4-35B-A3B-GGUF', 'unsloth/gpt-oss-20b-GGUF', 'unsloth/Qwen3.5-9B-GGUF', 'unsloth/Qwen3.5-4B-GGUF', 'unsloth/Qwen3.5-0.8B-GGUF'];

const app = document.getElementById('app')!;
const working = new Map<string, Working>();
const mistakes = new Map<string, string>();
let models: local.Model[] = [];
let memory = 0, free = 0, supported = true;
let tab: Tab | null = null;
let screen: { kind: 'chat' | 'agent'; model: local.Model } | null = null;
let removing = '';
let query = '', shown = '', results: local.Found[] | null = null, searching = false, searchFailed = '';
const offers = new Map<string, Build[] | string>();
const opened = new Set<string>();
let engine: { state: string; error: string | null } = { state: 'stopped', error: null }, engineHere = false, log: string | null = null;

const text = (error: unknown) => error instanceof Error ? error.message : String(error);
const isStopped = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
const failed = (place: string) => (error: unknown) => { mistakes.set(place, text(error)); draw(); };
const mistake = (place: string) => mistakes.has(place) && el('div', { class: 'mistake', role: 'alert' }, `${t.failed}: ${mistakes.get(place)}`);

async function refresh(): Promise<void> {
  // a download and a removal change it
  local.measure().then((now) => { free = now.free; }).catch(() => {});
  models = await local.models();
  engineHere = await local.hasEngine();
  engine = await local.program.state();
  tab ??= models.length ? 'mine' : 'find';
  draw();
}

// MARK: - Downloads

function begin(model: local.Model): void {
  if (working.has(model.id)) { return; }
  const work: Working = { step: null, from: -1, since: Date.now(), stop: new AbortController() };
  working.set(model.id, work);
  mistakes.delete(model.id);
  void volkterm.store.set('paused:' + model.id, null);
  draw();
  local.download(model, (step) => {
    if (step.step !== work.step?.step || work.from < 0) { work.from = step.received; work.since = Date.now(); }
    work.step = step;
    show(model.id);
  }, work.stop.signal).catch((error) => {
    if (!isStopped(error)) { mistakes.set(model.id, text(error)); }
  }).finally(() => { working.delete(model.id); refresh().catch(failed('page')); });
}

function pause(model: local.Model): void {
  void volkterm.store.set('paused:' + model.id, true);
  working.get(model.id)?.stop.abort();
}

/** Only the bar moves: drawing the page again would take the focus and the place it was scrolled to. */
function show(id: string): void {
  const step = working.get(id)?.step, bar = document.getElementById('bar:' + id) as HTMLProgressElement | null, line = document.getElementById('line:' + id);
  if (!bar || !line) { return; }
  if (step && step.total > 0) { bar.max = step.total; bar.value = step.received; } else { bar.removeAttribute('value'); }
  line.textContent = progress(id);
}

function progress(id: string): string {
  const work = working.get(id), step = work?.step;
  if (!work || !step) { return t.getting + '…'; }
  if (step.step === 'unpack') { return t.unpacking + '…'; }
  const name = step.step === 'engine' ? t.engineGet : t.getting;
  if (!step.total) { return name + '…'; }
  const speed = (step.received - work.from) / Math.max(1, (Date.now() - work.since) / 1000);
  const left = speed > 0 && Date.now() - work.since > 3000 ? ` · ${t.speedOf(gb(speed))} · ${t.left(time((step.total - step.received) / speed))}` : '';
  return `${name}: ${gb(step.received)} / ${gb(step.total)}${left}`;
}

// MARK: - My models

function mine(): Child[] {
  if (!models.length) { return [el('p', {}, t.first), el('button', { class: 'primary', onclick: () => go('find') }, t.find)]; }
  return models.map((model) => el('article', {},
    el('div', { class: 'row' }, el('div', { class: 'grow' }, el('h3', {}, model.id), el('div', { class: 'muted' }, `${model.repo} · ${gb(model.size)}`)), model.ready ? null : fitting(model.size)),
    mistake(model.id),
    ...(model.ready ? here(model) : coming(model))));
}

function here(model: local.Model): Child[] {
  if (removing === model.id) {
    return [el('div', { class: 'row' }, el('span', { class: 'grow' }, t.removeAsk(gb(model.size))),
      el('button', { onclick: () => { removing = ''; draw(); } }, t.keep),
      el('button', { onclick: () => { removing = ''; local.remove(model).then(refresh).catch(failed(model.id)); } }, t.remove))];
  }
  const context = el('select', { title: t.contextHint }) as HTMLSelectElement;
  const steps = [...new Set([8192, 16384, 32768, 65536, 131072, 262144, model.context])].sort((a, b) => a - b);
  for (const step of steps) { context.append(el('option', { value: String(step), selected: step === model.context }, t.tokens(step))); }
  context.onchange = () => { local.setContext(model, Number(context.value)).then(refresh).catch(failed(model.id)); };
  return [el('div', { class: 'row' },
    el('button', { class: 'primary', onclick: () => open('chat', model) }, t.chat), el('button', { onclick: () => open('agent', model) }, t.agent),
    el('button', { class: 'quiet', onclick: () => { removing = model.id; draw(); } }, t.remove)),
    el('label', { class: 'muted', title: t.contextHint }, t.context, context)];
}

function coming(model: local.Model): Child[] {
  const drop = el('button', { class: 'quiet', onclick: () => { working.get(model.id)?.stop.abort(); local.remove(model).then(refresh).catch(failed(model.id)); } }, t.cancel);
  if (!working.has(model.id)) { return [el('div', { class: 'row' }, el('button', { class: 'primary', onclick: () => begin(model) }, mistakes.has(model.id) ? t.again : t.resume), drop)]; }
  queueMicrotask(() => show(model.id));
  return [el('progress', { id: 'bar:' + model.id, ariaLabel: t.getting }),
    el('div', { class: 'muted', id: 'line:' + model.id }, progress(model.id)), el('div', { class: 'row' }, el('button', { onclick: () => pause(model) }, t.pause), drop)];
}

// MARK: - Finding one

const fitting = (size: number) => { const how = fit(size, { memory, free }); return el('span', { class: 'fit ' + how }, t[how]); };

async function offer(repo: string): Promise<void> {
  if (offers.has(repo)) { return; }
  offers.set(repo, []);
  try { offers.set(repo, builds(await local.files(repo))); } catch (error) { offers.set(repo, text(error)); }
  draw();
}

async function look(): Promise<void> {
  const asked = query;
  searching = true;
  searchFailed = '';
  results = asked === shown ? results : [];
  draw();
  try {
    const found = await local.search(asked);
    if (asked !== query) { return; }
    results = found;
    shown = asked;
    found.slice(0, 20).forEach((one) => { if (!one.gated) { void offer(one.id); } });
  } catch (error) { if (asked === query) { searchFailed = text(error) || '?'; results = null; } }
  if (asked === query) { searching = false; draw(); }
}

let starters: local.Found[] | null = null;
async function readStarters(): Promise<void> {
  if (starters) { return; }
  starters = [];
  const all = await Promise.all(suggested.map(async (id) => {
    try {
      const [one, entries] = await Promise.all([local.details(id), local.files(id)]);
      offers.set(id, builds(entries));
      return one;
    } catch { return null; }
  }));
  starters = all.filter((one): one is local.Found => one !== null && best(offers.get(one.id) as Build[], { memory, free }) !== null).slice(0, 3);
  draw();
}

function get(repo: local.Found, build: Build): void {
  local.add(repo, build).then(async (id) => {
    await refresh();
    go('mine');
    const model = models.find((one) => one.id === id);
    if (model && !model.ready) { begin(model); }
  }).catch(failed(repo.id));
}

function card(repo: local.Found, isStarter: boolean): HTMLElement {
  const all = offers.get(repo.id), found = Array.isArray(all) ? all : [], choice = best(found, { memory, free }) ?? best(found, { memory: 0, free: 0 }) ?? found[0] ?? null;
  const has = (build: Build) => models.some((model) => model.repo === repo.id && model.parts[0].path === build.parts[0].path);
  const button = (build: Build, main: boolean) => has(build) ? el('span', { class: 'muted' }, '✓ ' + t.have)
    : el('button', { class: main ? 'primary' : '', disabled: ['no', 'disk'].includes(fit(build.size, { memory, free })) || !supported, onclick: () => get(repo, build) }, `${t.get} · ${gb(build.size)}`);
  const isOpen = opened.has(repo.id);
  return el('article', {},
    el('div', { class: 'row' },
      el('div', { class: 'grow' }, el('h3', {}, repo.id.split('/')[1]), el('div', { class: 'muted' }, `${repo.id.split('/')[0]} · ↓ ${count(repo.downloads)} · ♥ ${count(repo.likes)}`)),
      choice && fitting(choice.size)),
    isStarter && el('div', {}, t.purpose[suggested.indexOf(repo.id)]),
    mistake(repo.id),
    repo.gated ? el('div', { class: 'muted' }, t.gated) : typeof all === 'string' ? el('div', { class: 'mistake' }, all) : null,
    el('div', { class: 'row' }, choice && button(choice, true),
      found.length > 1 && el('button', { class: 'quiet', ariaExpanded: String(isOpen), onclick: () => { if (isOpen) { opened.delete(repo.id); } else { opened.add(repo.id); } draw(); } }, t.sizes),
      el('button', { class: 'quiet', onclick: () => { volkterm.open(`https://huggingface.co/${repo.id}`).catch(failed(repo.id)); } }, t.page)),
    isOpen && el('div', { class: 'sizes' }, ...found.filter((build) => build !== choice).map((build) =>
      el('div', { class: 'row' }, el('span', { class: 'grow' }, build.quant || build.name), fitting(build.size), button(build, false)))));
}

let typing = 0;
function find(): Child[] {
  const input = el('input', { class: 'search', id: 'search', type: 'search', placeholder: t.search, ariaLabel: t.search, value: query }) as HTMLInputElement;
  input.oninput = () => {
    query = input.value;
    clearTimeout(typing);
    typing = window.setTimeout(() => { look().catch(failed('page')); }, 400);
  };
  if (results === null && !searching && !searchFailed) { queueMicrotask(() => { void look(); }); }
  if (memory || !supported) { void readStarters(); }
  return [
    !supported && el('div', { class: 'mistake' }, t.noEngine),
    models.length === 0 && el('p', {}, t.intro),
    el('p', { class: 'muted' }, [memory ? t.about(gb(memory / 1.073741824)) : '', free ? t.room(gb(free)) : ''].filter(Boolean).join(' ')),
    input,
    ...(query === '' && starters?.length ? [el('h2', {}, t.start), ...starters.map((one) => card(one, true))] : []),
    el('h2', {}, searching ? '…' : query ? t.results : t.popular),
    searchFailed ? el('div', { class: 'row' }, el('div', { class: 'mistake grow' }, `${t.offline}: ${searchFailed}`), el('button', { onclick: () => { starters = null; void look(); } }, t.again)) : null,
    ...(results ?? []).filter((one) => query !== '' || !starters?.some((other) => other.id === one.id)).map((one) => card(one, false)),
    results?.length === 0 && !searching ? el('p', {}, t.nothing) : null,
  ];
}

// MARK: - The engine

function engineTab(): Child[] {
  const act = (what: 'start' | 'stop') => () => { engine = { state: what === 'start' ? 'starting' : 'stopped', error: null }; draw(); local.program[what]().then(refresh).catch((error) => refresh().finally(() => failed('page')(error))); };
  const total = models.filter((model) => model.ready).reduce((sum, model) => sum + model.size, 0);
  return [
    el('h3', {}, engineHere ? t.engineState[engine.state as keyof typeof t.engineState] : t.engineNone),
    el('p', { class: 'muted' }, t.engineAbout), engine.error ? el('div', { class: 'mistake' }, engine.error) : null,
    total > 0 && el('p', {}, t.used(gb(total)) + (free ? ' ' + t.room(gb(free)) : '')),
    engineHere && el('div', { class: 'row' },
      engine.state === 'running' || engine.state === 'starting' ? el('button', { onclick: act('stop') }, t.turnOff) : el('button', { onclick: act('start') }, t.turnOn),
      el('button', { onclick: () => { local.program.log().then((all) => { log = all; draw(); }).catch(failed('page')); } }, t.log)),
    log !== null && el('pre', { class: 'log' }, log || '…'),
  ];
}

// MARK: - Chat

let talk: local.Message[] = [], answering: AbortController | null = null, speed = '', think = false, draft = '';

function open(kind: 'chat' | 'agent', model: local.Model): void {
  screen = { kind, model };
  mistakes.delete('screen');
  [talk, speed] = [[], ''];
  draw();
  if (kind === 'chat') { local.messages(model.id).then((all) => { if (screen?.model.id === model.id && !answering) { talk = all; draw(); toEnd(true); } }).catch(failed('screen')); } else { void readAgents(); }
}

function close(): void {
  answering?.abort();
  screen = null;
  refresh().catch(failed('page'));
}

const isAtEnd = () => { const main = document.querySelector('main'); return !main || main.scrollHeight - main.scrollTop - main.clientHeight < 40; };
const toEnd = (follow: boolean) => { const main = document.querySelector('main'); if (main && follow) { main.scrollTop = main.scrollHeight; } };

function prose(text: string): Child[] {
  return text.split('\n').flatMap((line, index) => {
    const heading = line.match(/^#{1,6} +(.*)$/), parts = (heading?.[1] ?? line.replace(/^(\s*)[*-] +/, '$1• ')).split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/);
    const made = parts.map((part) => /^\*\*[^*]+\*\*$/.test(part) ? el('b', {}, part.slice(2, -2)) : /^`[^`]+`$/.test(part) ? el('code', {}, part.slice(1, -1)) : part);
    return [index ? '\n' : '', ...(heading ? [el('b', {}, ...made)] : made)];
  });
}

function said(message: local.Message, isLast: boolean): HTMLElement {
  if (message.role === 'user') { return el('div', { class: 'said' }, message.text); }
  const isEmpty = !message.text && !message.thought;
  const box = el('div', { class: 'answer' },
    message.thought ? el('details', {}, el('summary', {}, message.text || !answering ? t.thought : t.thinking), message.thought) : null,
    isEmpty && isLast && answering ? el('div', { class: 'muted' }, t.waking) : null,
    ...blocks(message.text).map((block) => block.code ? el('pre', {}, block.text) : el('div', {}, ...prose(block.text))));
  if (message.text && !(isLast && answering)) {
    const copy = el('button', { class: 'quiet', onclick: () => { navigator.clipboard.writeText(message.text).then(() => { copy.textContent = t.copied; }).catch(failed('screen')); } }, t.copy);
    box.append(el('div', { class: 'row' }, copy, isLast && speed ? el('span', { class: 'muted' }, t.speed(speed)) : ''));
  }
  return box;
}

async function send(): Promise<void> {
  const model = screen?.model, words = draft.trim();
  if (!model || !words || answering) { return; }
  draft = '';
  mistakes.delete('screen');
  const answer: local.Message = { role: 'assistant', text: '', thought: '' }, before = [...talk, { role: 'user' as const, text: words, thought: '' }];
  talk = [...before, answer];
  const stop = answering = new AbortController();
  draw();
  toEnd(true);
  let waiting = false;
  try {
    await local.keep(model.id, before[before.length - 1]);
    await local.ask(model.id, before, think, (piece) => {
      answer.text += piece.text;
      answer.thought += piece.thought;
      if (piece.speed) { speed = String(Math.round(piece.speed)); }
      if (waiting) { return; }
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        const last = document.getElementById('last');
        if (!last || screen?.model.id !== model.id) { return; }
        const follow = isAtEnd(), isOpen = last.querySelector('details')?.open ?? false, made = said(answer, true);
        made.id = 'last';
        const details = made.querySelector('details');
        if (details) { details.open = isOpen; }
        last.replaceWith(made);
        toEnd(follow);
      });
    }, stop.signal);
  } catch (error) { if (!isStopped(error)) { mistakes.set('screen', text(error)); } }
  answering = null;
  // what came before a stop is worth keeping
  if (answer.text) { await local.keep(model.id, answer).catch(failed('screen')); } else if (screen?.model.id === model.id) { talk = before; }
  if (screen?.model.id === model.id) { const follow = isAtEnd(); draw(); toEnd(follow); document.getElementById('words')?.focus(); }
}

function chat(model: local.Model): Child[] {
  const words = el('textarea', { id: 'words', placeholder: t.write, ariaLabel: t.write, value: draft }) as HTMLTextAreaElement;
  words.oninput = () => { draft = words.value; };
  words.onkeydown = (event) => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); void send(); } };
  const thinks = el('input', { type: 'checkbox', checked: think }) as HTMLInputElement;
  thinks.onchange = () => { think = thinks.checked; };
  const list = talk.map((message, index) => { const made = said(message, index === talk.length - 1); if (index === talk.length - 1) { made.id = 'last'; } return made; });
  return [
    head(model, talk.length > 0 && !answering && el('button', { onclick: () => { local.forget(model.id).then(() => { talk = []; draw(); }).catch(failed('screen')); } }, t.fresh)),
    el('main', {}, el('div', { class: 'talk', ariaLive: 'off' }, ...list), mistake('screen')),
    el('footer', {}, words, el('div', { class: 'row' }, el('label', { class: 'muted grow' }, thinks, t.think),
      answering ? el('button', { onclick: () => answering?.abort() }, t.stop) : el('button', { class: 'primary', onclick: () => { void send(); } }, t.send))),
  ];
}

const head = (model: local.Model, more: Child) => el('div', { class: 'row', style: 'margin-bottom: 10px' }, el('button', { onclick: close }, '‹ ' + t.back), el('h1', { class: 'grow' }, model.id), more);

// MARK: - An agent

let agents: string[] | null = null, agent = '', folder: string | null = null, starting = false;
const project = volkterm.folder('project');

async function readAgents(): Promise<void> {
  try {
    const programs = (await volkterm.sessions.programs()).filter((one) => one.installed && ['claude', 'codex'].includes(one.command));
    agents = programs.map((one) => one.name);
    agent = agents.includes(agent) ? agent : agents[0] ?? '';
    folder = await project.path();
  } catch (error) { mistakes.set('screen', text(error)); }
  draw();
}

function agentForm(model: local.Model): Child[] {
  const choice = el('select', { id: 'agent' }) as HTMLSelectElement;
  for (const name of agents ?? []) { choice.append(el('option', { selected: name === agent }, name)); }
  choice.onchange = () => { agent = choice.value; };
  const start = async () => {
    starting = true;
    mistakes.delete('screen');
    draw();
    try {
      await volkterm.sessions.start({ agent, model: model.id, program: 'engine', context: model.context, folder: folder ?? undefined, name: `${agent}: ${model.id}` });
      screen = null;
    } catch (error) { mistakes.set('screen', text(error)); }
    starting = false;
    draw();
  };
  return [head(model, null), el('main', {},
    el('p', {}, t.agentIntro), model.context < 65536 ? el('p', { class: 'muted' }, t.small) : null,
    agents?.length === 0 ? el('p', {}, t.noAgents) : el('div', { class: 'form' },
      el('label', { htmlFor: 'agent' }, t.which), choice, el('span', {}, t.folder),
      el('div', { class: 'row' }, el('span', { class: 'path', title: folder ?? '' }, folder ? '\u200e' + folder : t.noFolder),
        el('button', { onclick: () => { project.ask().then((path) => { folder = path; draw(); }).catch(failed('screen')); } }, t.choose))),
    mistake('screen'), el('button', { class: 'primary', disabled: starting || !agent, onclick: () => { void start(); } }, t.go))];
}

// MARK: - The page

function go(to: Tab): void {
  tab = to;
  if (to === 'engine') { log = null; refresh().catch(failed('page')); }
  draw();
}

function draw(): void {
  const active = document.activeElement?.id, field = document.activeElement as HTMLInputElement | null, place = field && 'selectionStart' in field ? field.selectionStart : null;
  const scrolled = document.querySelector('main')?.scrollTop ?? 0;
  if (screen) { app.replaceChildren(...(screen.kind === 'chat' ? chat(screen.model) : agentForm(screen.model)).filter((child): child is Node => child instanceof Node)); } else {
    const tabs: [Tab, string][] = [['mine', t.mine], ['find', t.find], ['engine', t.settings]];
    app.replaceChildren(el('nav', {}, ...tabs.map(([name, title]) => el('button', { class: tab === name ? 'on' : '', ariaCurrent: tab === name ? 'page' : 'false', onclick: () => go(name) }, title))),
      el('main', {}, mistake('page'), ...(tab === 'mine' ? mine() : tab === 'find' ? find() : tab === 'engine' ? engineTab() : [])));
  }
  const main = document.querySelector('main');
  if (main) { main.scrollTop = scrolled; }
  if (active) {
    const again = document.getElementById(active) as HTMLInputElement | null;
    again?.focus();
    if (again && place !== null) { try { again.setSelectionRange(place, place); } catch { /* not every field has a caret */ } }
  }
}

volkterm.onUpdate(({ theme, language }) => {
  document.documentElement.style.setProperty('--fg', theme.text);
  document.documentElement.style.setProperty('--bg', theme.background);
  if (speak(language)) { draw(); }
});

local.computer().then((computer) => {
  [memory, free, supported] = [computer.memory, computer.free, engineBuild(computer) !== null];
  draw();
}).catch(failed('page'));

refresh().then(async () => {
  for (const model of models) { if (!model.ready && !await volkterm.store.get('paused:' + model.id)) { begin(model); } }
}).catch(failed('page'));
