import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packs } from './packs.ts';
import { after, clock, joined, languages, packFor, variants } from './text.ts';

test('words become one text', () => {
  assert.equal(joined([{ text: 'Hello,' }, { text: 'world.' }, { text: '\n\n', join: true }, { text: 'Next' }]), 'Hello, world.\n\nNext');
  assert.equal(joined([{ text: '你' }, { text: '好', join: true }]), '你好');
  assert.equal(joined([]), '');
});

test('a new dictation goes after the text', () => {
  assert.equal(after('', 'One.'), 'One.');
  assert.equal(after('One.', 'Two.'), 'One. Two.');
  assert.equal(after('One.\n', 'Two.'), 'One.\nTwo.');
  assert.equal(after('One.', ''), 'One.');
});

test('a language finds its model', () => {
  const none = () => false;
  assert.equal(packFor('en', none)?.name, 'en-ru-uk.tzf.gz');
  assert.equal(packFor('ru', none)?.name, 'en-ru-uk.tzf.gz');
  assert.equal(packFor('fa', none)?.name, 'fa.tzf.gz');
  assert.equal(packFor('fa', (pack) => pack.name === 'en-fa.tzf.gz')?.name, 'en-fa.tzf.gz');
  assert.equal(packFor('xx', none), null);
  for (const language of languages) { assert.ok(packFor(language, none), language); }
  assert.equal(new Set(packs.map((pack) => pack.name)).size, packs.length);
});

test('a language finds its codes in the model', () => {
  assert.deepEqual(variants('ru', ['en', 'ru', 'uk']), ['ru']);
  assert.deepEqual(variants('uz', ['uz-Latn', 'uz-Cyrl']), ['uz-Latn', 'uz-Cyrl']);
  assert.deepEqual(variants('no', ['nl', 'nb', 'nn']), ['nb', 'nn']);
});

test('time', () => assert.equal(clock(125.4), '2:05'));
