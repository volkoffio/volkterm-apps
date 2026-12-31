import { check, digest } from './radar';
import { count, items, mark, open, settings, type State } from './data';
import { ready } from './strings';

volkterm.onJob(async (name) => {
  await ready;
  await open();
  try {
    await (name === 'digest' ? digest() : check());
  } finally {
    await count();
  }
});

/** `posts`: what is new and worth a reply, best first, as text with a link each. `mark`: what was done about one. */
volkterm.onAction(async (name, { limit, url, state }) => {
  await open();
  if (name === 'mark') {
    if (!['new', 'answered', 'dismissed'].includes(state)) throw new Error('state is new, answered or dismissed');
    const [post] = await items('WHERE url = ?', [url]);
    if (!post) throw new Error(`no post ${url}`);
    await mark(post.id, state as State);
    await count();
    return {};
  }
  const { least } = await settings();
  const posts = await items("WHERE state = 'new' AND score >= ? ORDER BY score DESC, at DESC LIMIT ?", [least, Math.min(limit ?? 10, 100)]);
  return { count: posts.length, text: posts.map((one) => `${one.score}  ${one.title || one.text.slice(0, 120)}\n${one.url}\n${one.why ?? ''}`).join('\n\n') };
});
