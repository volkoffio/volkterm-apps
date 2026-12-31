import type { Post, Settings, Source } from './data';

type Found = Omit<Post, 'source' | 'phrase'>;

interface Site {
  /** Minutes between two questions to it, by what it allows without a key. */
  every: number;
  /** A search for `phrase`; the words are checked here again unless `trusts` says the site's own search is to be believed. */
  search?: (phrase: string, since: number) => Promise<Found[]>;
  /** Everything new in the places the person named, to look through for all the phrases. */
  read?: (settings: Settings) => Promise<{ found: Found[]; errors: string[] }>;
  trusts?: boolean;
}

const sleep = (time: number) => new Promise((done) => setTimeout(done, time));

const refused = (answer: VolktermResponse) => answer.status === 403 || answer.status === 429;

async function get(url: string, params: Record<string, string | number> = {}): Promise<VolktermResponse> {
  const query = new URLSearchParams(Object.entries(params).map(([name, value]) => [name, String(value)])).toString();
  const send = () => volkterm.fetch(query ? `${url}?${query}` : url);
  let answer = await send();
  for (let more = 3; more > 0 && refused(answer); more--) {
    // GitHub says when; its limit is shared by everybody behind the same address
    const wait = Number(answer.headers['retry-after']) * 1000 || Number(answer.headers['x-ratelimit-reset']) * 1000 - Date.now();
    if (!(wait < 70_000)) break;
    await sleep(Math.max(wait, 0) + 1500);
    answer = await send();
  }
  if (!answer.ok) throw new Error(`${new URL(url).hostname}: ${refused(answer) ? 'too many requests, will try later' : `HTTP ${answer.status}`}`);
  return answer;
}

/** The text of a piece of HTML, which is parsed and never shown. */
export function plain(html: string): string {
  const page = new DOMParser().parseFromString(html.replace(/<(br|\/?p|\/li)\b[^>]*>/gi, "\n$&"), 'text/html');
  return (page.body.textContent ?? '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

const seconds = (at: number) => Math.floor(at / 1000);

const hn: Site = {
  every: 30,
  async search(phrase, since) {
    const answer = await (await get('https://hn.algolia.com/api/v1/search_by_date', {
      query: phrase, tags: '(story,comment)', numericFilters: `created_at_i>${seconds(since)}`, hitsPerPage: 30,
    })).json();
    return answer.hits.map((hit: any) => ({
      url: `https://news.ycombinator.com/item?id=${hit.objectID}`, title: hit.title ?? hit.story_title ?? '', text: plain(hit.comment_text ?? hit.story_text ?? ''),
      author: hit.author ?? '', place: hit.title ? '' : 'comment', at: hit.created_at_i * 1000,
    }));
  },
};

const stackoverflow: Site = {
  every: 180,
  async search(phrase, since) {
    const answer = await (await get('https://api.stackexchange.com/2.3/search/excerpts', {
      order: 'desc', sort: 'creation', q: phrase, site: 'stackoverflow', fromdate: seconds(since), pagesize: 20,
    })).json();
    return answer.items.map((item: any) => ({
      url: item.item_type === 'answer' ? `https://stackoverflow.com/a/${item.answer_id}` : `https://stackoverflow.com/q/${item.question_id}`,
      title: plain(item.title), text: plain(item.body), author: '', place: item.item_type, at: item.creation_date * 1000,
    }));
  },
};

const github: Site = {
  every: 60,
  async search(phrase, since) {
    const day = new Date(since).toISOString().slice(0, 10);
    const answer = await (await get('https://api.github.com/search/issues', { q: `${phrase} is:issue created:>=${day}`, sort: 'created', per_page: 20 })).json();
    return answer.items.map((item: any) => ({
      url: item.html_url, title: item.title, text: item.body ?? '', author: item.user?.login ?? '', place: item.repository_url.split('/').slice(-2).join('/'),
      at: Date.parse(item.created_at),
    }));
  },
};

const bluesky: Site = {
  every: 30,
  async search(phrase, since) {
    const answer = await (await get('https://api.bsky.app/xrpc/app.bsky.feed.searchPosts', { q: phrase, sort: 'latest', limit: 30, since: new Date(since).toISOString() })).json();
    return answer.posts.map((post: any) => ({
      url: `https://bsky.app/profile/${post.author.handle}/post/${post.uri.split('/').pop()}`, title: '', text: post.record.text ?? '',
      author: post.author.handle, place: '', at: Date.parse(post.indexedAt),
    }));
  },
};

const lemmy: Site = {
  every: 60,
  async search(phrase) {
    const answer = await (await get('https://lemmy.world/api/v3/search', { q: phrase, type_: 'Posts', sort: 'New', limit: 20 })).json();
    return answer.posts.map(({ post, creator, community }: any) => ({
      url: post.ap_id, title: post.name, text: post.body ?? '', author: creator.name, place: community.name, at: Date.parse(post.published),
    }));
  },
};

/** RSS and Atom. */
export function feed(xml: string): Found[] {
  const page = new DOMParser().parseFromString(xml.trim(), 'text/xml');
  if (page.querySelector('parsererror')) throw new Error('not a feed');
  const place = plain(page.querySelector('channel > title, feed > title')?.textContent ?? '');
  return [...page.querySelectorAll('item, entry')].map((entry) => {
    const text = (...names: string[]) => names.map((name) => entry.getElementsByTagName(name)[0]?.textContent).find(Boolean) ?? '';
    const link = entry.getElementsByTagName('link')[0];
    return {
      url: straight(text('guid').startsWith('http') ? text('guid') : link?.getAttribute('href') ?? link?.textContent ?? ''), title: plain(text('title')),
      text: plain(text('description', 'content', 'summary')), author: text('dc:creator', 'name').trim(), place, at: Date.parse(text('pubDate', 'published', 'updated')) || Date.now(),
    };
  }).filter((post) => /^https?:/.test(post.url));
}

/** Google's feeds link through google.com/url. */
function straight(url: string): string {
  const at = url.trim();
  if (!at.startsWith('https://www.google.com/url?')) return at;
  return new URL(at).searchParams.get('url') ?? at;
}

const habr: Site = {
  every: 60,
  async search(phrase) {
    const answer = await get('https://habr.com/ru/rss/search/', { q: phrase, order_by: 'date', target_type: 'posts', hl: 'ru' });
    return feed(await answer.text()).map((post) => ({ ...post, place: '' }));
  },
};

const telegram: Site = {
  every: 30,
  async read({ channels }) {
    return each(channels, async (channel) => {
      const answer = await get(`https://t.me/s/${encodeURIComponent(channel)}`);
      const page = new DOMParser().parseFromString(await answer.text(), 'text/html'), messages = [...page.querySelectorAll('[data-post]')];
      if (!messages.length) throw new Error(`t.me/${channel}: no public posts`);
      return messages.map((message) => ({
        url: `https://t.me/${message.getAttribute('data-post')}`, title: '', text: plain(message.querySelector('.tgme_widget_message_text')?.innerHTML ?? ''),
        author: '', place: channel, at: Date.parse(message.querySelector('time[datetime]')?.getAttribute('datetime') ?? '') || Date.now(),
      }));
    });
  },
};

const feeds: Site = {
  every: 30,
  // each feed is a search already: Google Alerts looked for the words
  trusts: true,
  read: ({ feeds }) => each(feeds, async (url) => feed(await (await get(url)).text())),
};

/** All of them, though some fail. */
async function each(all: string[], read: (one: string) => Promise<Found[]>) {
  const found: Found[] = [];
  const errors: string[] = [];
  for (const one of all) {
    try { found.push(...await read(one)); } catch (error) { errors.push(String((error as Error).message)); }
  }
  return { found, errors };
}

/** How many words apart those of a phrase may be: across a long text they meet by chance. */
const near = 25;

/** Whether the words of the phrase stand near each other, whatever their endings: `session` finds `sessions`. */
export function mentions(phrase: string, text: string): boolean {
  const here = text.toLowerCase(), quoted = phrase.match(/^["“«](.+)["”»]$/);
  if (quoted) return here.includes(quoted[1].toLowerCase());
  const words = here.match(/[\p{L}\p{N}]+/gu) ?? [], wanted = phrase.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const last = new Map<string, number>();
  return wanted.length > 0 && words.some((word, at) => {
    for (const one of wanted) if (word === one || (one.length > 3 && word.startsWith(stem(one)))) last.set(one, at);
    return last.size === new Set(wanted).size && at - Math.min(...last.values()) < near;
  });
}

/** Without a plural's or a case's ending, roughly. */
const stem = (word: string) => /[а-я]/.test(word) ? word.slice(0, Math.max(4, word.length - 2)) : word.replace(/s$/, '');

const sites: Record<Source, Site> = { hn, stackoverflow, github, bluesky, lemmy, habr, telegram, feeds };

export const pause = (source: Source) => sites[source].every * 60_000;

/** Hands over what `source` has since then about each of the phrases, as it comes: a refusal half way keeps the rest. */
export async function look(source: Source, settings: Settings, since: number, take: (posts: Post[]) => Promise<unknown>): Promise<void> {
  const site = sites[source];
  const add = (posts: Found[], phrase: string | null) => {
    const found: Post[] = [];
    for (const post of posts) {
      if (!(post.at >= since)) continue;
      const text = `${post.title}\n${post.text}`;
      const match = phrase !== null ? (site.trusts || mentions(phrase, text) ? phrase : undefined)
        : settings.phrases.find((one) => mentions(one, text)) ?? (site.trusts ? '' : undefined);
      if (match !== undefined && text.trim()) found.push({ ...post, source, phrase: match });
    }
    return take(found);
  };
  if (site.read) {
    const { found, errors } = await site.read(settings);
    await add(found, null);
    if (errors.length) throw new Error(errors.join('; '));
  }
  if (site.search) {
    for (const phrase of settings.phrases) {
      await add(await site.search(phrase, since), phrase);
      // GitHub takes ten questions a minute without a key
      await sleep(source === 'github' ? 6500 : 400);
    }
  }
}
