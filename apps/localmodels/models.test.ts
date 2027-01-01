import assert from 'node:assert/strict';
import { test } from 'node:test';
import { best, blocks, builds, engineBuild, fit, mended, modelID, preset, readComputer, reader } from './models.ts';

const file = (path: string, gb: number) => ({ path, size: 1, lfs: { oid: path, size: gb * 1e9 } });

test('the parts of one build belong together, and helpers are no models', () => {
  const found = builds([
    file('UD-Q4_K_M/M-UD-Q4_K_M-00002-of-00002.gguf', 11), file('UD-Q4_K_M/M-UD-Q4_K_M-00001-of-00002.gguf', 23), file('M-Q8_0-00001-of-00003.gguf', 5),
    file('mmproj-F16.gguf', 1), file('MTP/mtp-M-Q4_K.gguf', 1), file('M-Q2_K.gguf', 9), { path: 'README.md', size: 5 },
  ]);
  assert.deepEqual(found.map((build) => [build.name, build.quant, build.size]), [['M-Q2_K', 'Q2_K', 9e9], ['M-UD-Q4_K_M', 'UD-Q4_K_M', 34e9]]);
  assert.deepEqual(found[1].parts.map((part) => part.path.slice(-19)), ['-00001-of-00002.gguf'.slice(1), '-00002-of-00002.gguf'.slice(1)]);
});

test('the best build is the one that fits', () => {
  const all = builds([file('M-Q4_K_M.gguf', 20), file('M-Q3_K_S.gguf', 12), file('M-Q8_0.gguf', 40)]);
  assert.equal(best(all, { memory: 64e9, free: 0 })?.quant, 'Q4_K_M');
  assert.equal(best(all, { memory: 20e9, free: 0 })?.quant, 'Q3_K_S');
  assert.equal(best(all, { memory: 64e9, free: 15e9 })?.quant, 'Q3_K_S');
  assert.equal(best(all, { memory: 8e9, free: 0 }), null);
  assert.equal(best(builds([file('M-Q2_K.gguf', 2), file('M-UD-IQ1_S.gguf', 1)]), { memory: 8e9, free: 0 }), null);
  assert.deepEqual([3e9, 9e9, 20e9].map((size) => fit(size, { memory: 16e9, free: 0 })), ['good', 'tight', 'no']);
  assert.equal(fit(3e9, { memory: 16e9, free: 4e9 }), 'disk');
});

test('each computer has its engine', () => {
  const mac = readComputer('os=Darwin\narch=arm64\nmemory=68719476736\nfree=5\n');
  assert.equal(mac.memory, 68719476736);
  assert.match(engineBuild(mac)?.url ?? '', /macos-arm64/);
  assert.match(engineBuild(readComputer('os=Windows\r\narch=AMD64\r\n'))?.url ?? '', /win-vulkan-x64/);
  assert.match(engineBuild(readComputer('os=Linux\narch=aarch64\n'))?.url ?? '', /vulkan-arm64/);
  assert.equal(engineBuild(readComputer('os=Darwin\narch=x86_64\n')), null);
});

test('a template that refuses a later system message is mended', () => {
  assert.match(mended("<|im_start|> {{- raise_exception('System message must be at the beginning.') }}") ?? '', /content \+ '<\|im_end\|>/);
  assert.equal(mended('<|im_start|> plain'), null);
});

test('the engine reads the paths of its system', () => {
  assert.equal(modelID('My model: [Q4]'), 'My-model-Q4-');
  const model = { id: 'M', path: 'models/M/a.gguf', context: 4096, template: true };
  assert.match(preset([model], 'C:\\a b'), /model = C:\\a b\\models\\M\\a\.gguf\n/);
  assert.match(preset([model], '/a'), /chat-template-file = \/a\/templates\/M\.jinja/);
});

test('an event cut in two is read whole', () => {
  let text = '';
  const read = reader((piece) => { text += piece.text; });
  read('data: {"choices":[{"delta":{"con'); read('tent":"Hi"}}]}\n\ndata: [DONE]\n');
  assert.equal(text, 'Hi');
});

test('code stands apart from text', () => {
  assert.deepEqual(blocks('A\n```js\nx\n```\nB'), [{ code: false, text: 'A' }, { code: true, text: 'x' }, { code: false, text: 'B' }]);
});
