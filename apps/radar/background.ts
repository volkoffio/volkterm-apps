import { check, digest } from './radar';
import { count, items, open, settings } from './data';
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

/** For pipelines and other apps: what is new and worth a reply, best first, as text with a link each. */
volkterm.onAction(async (_, { limit }) => {
  await open();
  const { least } = await settings();
  const posts = await items("WHERE state = 'new' AND score >= ? ORDER BY score DESC, at DESC LIMIT ?", [least, Math.min(limit ?? 10, 100)]);
  return { count: posts.length, text: posts.map((one) => `${one.score}  ${one.title || one.text.slice(0, 120)}\n${one.url}\n${one.why ?? ''}`).join('\n\n') };
});
