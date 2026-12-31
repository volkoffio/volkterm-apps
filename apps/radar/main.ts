import { isBlank, items, mark, open, save, see, settings, sources, type Item, type Settings, type Source, type State } from './data';
import { digest, draft, findChat, looks } from './radar';
import { ago, ready, t } from './strings';

const names: Record<Source, string> = {
  hn: 'Hacker News', stackoverflow: 'Stack Overflow', github: 'GitHub', bluesky: 'Bluesky', lemmy: 'Lemmy', habr: 'Habr', telegram: 'Telegram', feeds: 'Google Alerts',
};

type Tab = State | 'low' | 'waiting';
const tabs: Tab[] = ['new', 'answered', 'dismissed', 'low', 'waiting'];
const where: Record<Tab, string> = {
  new: "state = 'new' AND score >= ?1", low: "state = 'new' AND score < ?1", waiting: "state = 'new' AND score IS NULL AND ?1 >= 0",
  answered: "state = 'answered' AND ?1 >= 0", dismissed: "state = 'dismissed' AND ?1 >= 0",
};

let tab: Tab = 'new', inSettings = false, failure = '';
/** Drafts being written. */
const writing = new Set<number>();
const root = document.getElementById('app')!;

/** Posts are strangers' text, so everything goes into the page as text. */
function el<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, properties: Record<string, unknown> | null = null, ...children: (Node | string | null | false)[]) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children.filter((one): one is Node | string => one !== null && one !== false));
  return node;
}

/** What a button does; its mistake shows over the list. */
const button = (label: string, act: () => unknown, className = '', disabled = false) => el('button', {
  className, disabled,
  onclick: async () => {
    failure = '';
    try { await act(); } catch (error) { failure = String((error as Error).message); }
    await show();
  },
}, label);

function card(item: Item): HTMLElement {
  const move = (state: State) => () => mark(item.id, state);
  const text = el('textarea', { value: item.draft ?? '', rows: 6, ariaLabel: t('draft') });
  text.onchange = () => volkterm.db.run('UPDATE posts SET draft = ? WHERE id = ?', [text.value, item.id]);
  const copy = button(t('copy'), () => {
    text.select();
    document.execCommand('copy');
  });
  return el('article', null,
    el('div', { className: 'top' },
      item.score !== null && el('span', { className: `score ${item.score >= 8 ? 'high' : ''}` }, String(item.score)),
      el('span', { className: 'source' }, names[item.source]),
      el('span', { className: 'muted' }, [item.place, item.author, ago(item.at)].filter(Boolean).join(' · '))),
    item.title ? el('h2', null, item.title) : null,
    el('p', { className: 'text' }, item.text.slice(0, 700)),
    item.why ? el('p', { className: 'why' }, item.why) : null,
    item.draft !== null && el('div', { className: 'draft' }, text, copy),
    el('div', { className: 'row' },
      button(t('open'), () => volkterm.open(item.url), 'primary'),
      item.state === 'new' && button(writing.has(item.id) ? t('drafting') : item.draft === null ? t('draft') : t('again'), async () => {
        writing.add(item.id);
        void show();
        try { await draft(item); } finally { writing.delete(item.id); }
      }, '', writing.has(item.id)),
      item.state === 'new' && button(t('answered'), move('answered')),
      item.state === 'new' && button(t('dismissed'), move('dismissed')),
      item.state !== 'new' && button(t('back'), move('new'))));
}

async function feed(): Promise<Node[]> {
  const now = await settings(), { least, sources: chosen } = now, past = await looks(), jobs = await volkterm.jobs.list();
  if (isBlank(now)) {
    return [
      el('header', null, el('h1', null, t('radar'))),
      ...mistake(),
      el('p', null, t('intro')),
      el('div', { className: 'row start' }, button(t('setUp'), () => { inSettings = true; }, 'primary')),
    ];
  }
  const running = jobs.some((job) => job.name === 'check' && job.running);
  const counts = await Promise.all(tabs.map(async (one) => Number((await volkterm.db.query(`SELECT count(*) AS n FROM posts WHERE ${where[one]}`, [least]))[0].n)));
  const list = await items(`WHERE ${where[tab]} ORDER BY ${tab === 'new' ? 'score DESC, at DESC' : tab === 'low' || tab === 'waiting' ? 'at DESC' : 'changed DESC'} LIMIT 100`, [least]);
  if (tab === 'new' && !document.hidden) await see(list);
  const last = Math.max(0, ...Object.values(past).map((one) => one?.at ?? 0));
  const agents = await volkterm.agent.list(), agentError = await volkterm.store.get('agentError');
  const bad = chosen.filter((one) => past[one]?.error).map((one) => `${names[one]}: ${past[one]!.error}`);
  return [
    el('header', null, el('h1', null, t('radar')),
      el('span', { className: 'muted' }, running ? t('looking') : last ? t('last', ago(last)) : t('never')),
      button(t('refresh'), () => volkterm.jobs.run('check'), '', running),
      button(t('settings'), () => { inSettings = true; })),
    el('nav', null, ...tabs.map((one, index) => button(`${t(one)} ${counts[index]}`, () => { tab = one; }, one === tab ? 'on' : ''))),
    ...mistake(),
    ...notes(agents.length ? '' : t('noAgent'), agentError ? `${t('agent')}: ${agentError}` : '', ...bad),
    ...(list.length ? list.map(card) : [el('p', { className: 'muted' }, last ? t('empty') : t('first'))]),
  ];
}

/** Stays in sight however far down its button is. */
const mistake = () => failure ? [el('p', { className: 'note mistake', role: 'alert' }, failure)] : [];

const notes = (...all: string[]) => all.filter(Boolean).map((one) => el('p', { className: 'note' }, one));

const lines = (text: string) => [...new Set(text.split('\n').map((line) => line.trim()).filter(Boolean))];

async function form(): Promise<Node[]> {
  const now = await settings(), hasToken = await volkterm.keys.has('telegram');
  const change = async (part: Partial<Settings>) => save({ ...(await settings()), ...part });
  const area = (label: string, hint: string, value: string, rows: number, kept: (text: string) => Partial<Settings>) => {
    const field = el('textarea', { value, rows, ariaLabel: label });
    field.onchange = () => change(kept(field.value));
    return el('section', null, el('h2', null, label), field, el('p', { className: 'muted' }, hint));
  };
  const box = (source: Source) => {
    const input = el('input', { type: 'checkbox', checked: now.sources.includes(source) });
    input.onchange = async () => {
      const chosen = (await settings()).sources.filter((one) => one !== source);
      await change({ sources: input.checked ? [...chosen, source] : chosen });
    };
    return el('label', null, input, names[source]);
  };
  const least = el('input', { type: 'number', min: '0', max: '10', value: String(now.least), ariaLabel: t('least') });
  least.onchange = () => change({ least: Math.min(10, Math.max(0, Number(least.value) || 0)) });
  return [
    el('header', null, el('h1', null, t('settings')), button(t('done'), async () => {
      inSettings = false;
      if (!isBlank(await settings()) && !Object.keys(await looks()).length) void volkterm.jobs.run('check').catch(() => {});
    }, 'primary')),
    ...mistake(),
    area(t('phrases'), t('phrasesHint'), now.phrases.join('\n'), 10, (text) => ({ phrases: lines(text) })),
    area(t('about'), t('aboutHint'), now.about, 6, (text) => ({ about: text.trim() })),
    el('section', null, el('h2', null, t('sources')), el('div', { className: 'boxes' }, ...sources.map(box))),
    area(t('channels'), t('channelsHint'), now.channels.join('\n'), 3,
      (text) => ({ channels: lines(text).map((one) => one.replace(/^(https?:\/\/)?t\.me\/(s\/)?|^@/, '').replace(/\/.*$/, '')) })),
    area(t('feeds'), t('feedsHint'), now.feeds.join('\n'), 3, (text) => ({ feeds: lines(text) })),
    el('section', null, el('h2', null, t('least')), least),
    el('section', null, el('h2', null, t('bot')), el('p', { className: 'muted' }, t('botHint')),
      el('div', { className: 'row' },
        hasToken && el('span', null, t('tokenKept')),
        hasToken ? button(t('remove'), async () => { await volkterm.keys.remove('telegram'); await change({ chat: '' }); }) : button(t('token'), () => volkterm.keys.ask('telegram')),
        hasToken && button(t('find'), async () => {
          const chat = await findChat();
          if (chat === null) throw new Error(t('noChat'));
          await change({ chat });
        }),
        hasToken && !!now.chat && el('span', { className: 'muted' }, `${t('chat')} ${now.chat}`),
        hasToken && !!now.chat && button(t('test'), () => digest(true)))),
  ];
}

let turn = 0;

async function show(): Promise<void> {
  const mine = ++turn, page = await (inSettings ? form() : feed());
  // a later one began while this one read
  if (mine !== turn) return;
  const { scrollTop } = document.documentElement;
  root.replaceChildren(...page);
  document.documentElement.scrollTop = scrollTop;
}

/** Not while the person writes in the page: what they typed would go. */
function refresh(): void {
  if (!inSettings && !(document.activeElement instanceof HTMLTextAreaElement)) void show();
}

volkterm.onUpdate(({ theme }) => {
  document.documentElement.style.setProperty('--fg', theme.text);
  document.documentElement.style.setProperty('--bg', theme.background);
  refresh();
});

await ready;
await open();
await show();
volkterm.onJobEnd(refresh);
volkterm.onDataChange?.(refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
