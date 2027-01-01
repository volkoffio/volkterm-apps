import { packs, type Pack } from './packs.ts';

export type Word = { text: string; join?: boolean };

/** One text of the recognizer's words, which say themselves when they go without a space. */
export function joined(words: Word[]): string {
  let text = '';
  for (const word of words) { text += word.join || text === '' || text.endsWith('\n') ? word.text : ' ' + word.text; }
  return text.trim();
}

/** What is said now goes after what is there. */
export function after(before: string, said: string): string {
  if (!before.trim() || !said) { return before.trim() ? before : said; }
  return /\s$/.test(before) ? before + said : before + ' ' + said;
}

export const languages = [...new Set(packs.flatMap((pack) => pack.languages))];

/** One that is here already, else the one made for the fewest languages; English alone has none. */
export function packFor(language: string, here: (pack: Pack) => boolean): Pack | null {
  const able = packs.filter((pack) => pack.languages.includes(language));
  const wanted = language === 'en' ? able.filter((pack) => pack.languages.includes('ru')) : able.toSorted((a, b) => a.languages.length - b.languages.length);
  return able.find(here) ?? wanted[0] ?? null;
}

/** A model's own codes for a language: `uz` is `uz-Latn` and `uz-Cyrl` there, `no` is `nb` and `nn`. */
export function variants(language: string, codes: string[]): string[] {
  const own = (code: string) => code.toLowerCase().split('-')[0];
  const exact = codes.filter((code) => own(code) === language);
  return exact.length ? exact : codes.filter((code) => language === 'no' && ['nb', 'nn'].includes(own(code)!));
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
