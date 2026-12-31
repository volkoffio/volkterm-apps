/** What a source found, before it is kept. */
export interface Post {
  source: Source;
  url: string;
  title: string;
  text: string;
  author: string;
  /** Where on the source: a repository, a channel, a feed. */
  place: string;
  /** Milliseconds. */
  at: number;
  /** The phrase that led to it. */
  phrase: string;
}

export type State = 'new' | 'answered' | 'dismissed';

export interface Item extends Post {
  id: number;
  found: number;
  /** 0 to 10; null until the agent has read it. */
  score: number | null;
  why: string | null;
  draft: string | null;
  state: State;
  seen: number;
}

export const sources = ['hn', 'stackoverflow', 'github', 'bluesky', 'lemmy', 'habr', 'telegram', 'feeds'] as const;
export type Source = (typeof sources)[number];

export interface Settings {
  phrases: string[];
  /** What is promoted, for the agent that judges the posts and drafts replies. */
  about: string;
  sources: Source[];
  /** Public Telegram channels, without the @. */
  channels: string[];
  /** Google Alerts feeds. */
  feeds: string[];
  /** Posts under it are hidden and not reported. */
  least: number;
  /** The chat a daily digest goes to; none sends nothing. */
  chat: string;
}

export const defaults: Settings = {
  phrases: [],
  about: '',
  sources: [...sources],
  channels: [],
  feeds: [],
  least: 6,
  chat: '',
};

export async function settings(): Promise<Settings> {
  return { ...defaults, ...((await volkterm.store.get('settings')) as Partial<Settings> | null) };
}

/** Nothing to look for, or nothing to judge it by. */
export const isBlank = ({ phrases, feeds, about }: Settings) => !about || !(phrases.length || feeds.length);

export const save = (settings: Settings) => volkterm.store.set('settings', settings);

export const open = () => volkterm.db.migrate([`
CREATE TABLE posts (
  id INTEGER PRIMARY KEY, source TEXT NOT NULL, url TEXT NOT NULL UNIQUE, title TEXT NOT NULL, text TEXT NOT NULL, author TEXT NOT NULL, place TEXT NOT NULL,
  at INTEGER NOT NULL, phrase TEXT NOT NULL, found INTEGER NOT NULL, score REAL, why TEXT, tries INTEGER NOT NULL DEFAULT 0, draft TEXT,
  state TEXT NOT NULL DEFAULT 'new', changed INTEGER, sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX posts_state ON posts (state, score);
`, `ALTER TABLE posts ADD COLUMN seen INTEGER NOT NULL DEFAULT 0;`]);

/** The number on the app's icon: posts worth a reply that were not on screen yet. */
export async function count(): Promise<void> {
  const [{ n }] = await volkterm.db.query("SELECT count(*) AS n FROM posts WHERE state = 'new' AND seen = 0 AND score >= ?", [(await settings()).least]);
  await volkterm.badge(Number(n));
}

export async function see(items: Item[]): Promise<void> {
  const fresh = items.filter((one) => !one.seen).map((one) => one.id);
  if (fresh.length) await volkterm.db.run(`UPDATE posts SET seen = 1 WHERE id IN (${fresh.map(() => '?').join()})`, fresh);
  await count();
}

/** Keeps those not seen before; how many there were. */
export async function keep(posts: Post[]): Promise<number> {
  let added = 0;
  for (const post of posts) {
    const answer = await volkterm.db.run(
      'INSERT OR IGNORE INTO posts (source, url, title, text, author, place, at, phrase, found) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [post.source, post.url, post.title.slice(0, 300), post.text.slice(0, 4000), post.author, post.place, post.at, post.phrase, Date.now()]);
    if ('changes' in answer) added += answer.changes;
  }
  return added;
}

export const items = (sql: string, params: VolktermValue[] = []) => volkterm.db.query(`SELECT * FROM posts ${sql}`, params) as Promise<Item[]>;

export const mark = (id: number, state: State) => volkterm.db.run('UPDATE posts SET state = ?, changed = ? WHERE id = ?', [state, Date.now(), id]);
