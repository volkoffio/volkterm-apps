export type Part = { path: string; size: number; sha256: string };
/** One size of a model: a file, or several that belong together. */
export type Build = { name: string; quant: string; size: number; parts: Part[] };
export type Computer = { os: string; arch: string; memory: number; free: number };
export type Entry = { path: string; size: number; lfs?: { oid: string; size: number } };
export type Kept = { id: string; path: string; context: number; template: boolean };

export const engine = {
  version: 'b13875',
  builds: {
    'Darwin-arm64': ['macos-arm64.tar.gz', '5ed0a89db2143e5e9172aaccaa31cae10bb0e71323266e5c8d3915633295f13c'],
    'Linux-x64': ['ubuntu-vulkan-x64.tar.gz', '8acf8d99614752c3d6893522d4b1e4bdd2f053887dada88be5ed5040679b18e9'],
    'Linux-arm64': ['ubuntu-vulkan-arm64.tar.gz', '7eb77ef350d9cdb6bd72553a75c15c5091a62130feea13a4d4d8a6ea928ef39a'],
    'Windows-x64': ['win-vulkan-x64.zip', '4fc609f91b05f24581463c50c517f24468bba7cbf2f443adcd3e2c6468c9fc33'],
    'Windows-arm64': ['win-vulkan-arm64.zip', '5ff5ba103e2ef0f75fde2333c9b06a56956b43956f06c7a6b148ae5727815a46'],
  } as Record<string, [string, string]>,
};

export function engineBuild(computer: Computer): { url: string; sha256: string } | null {
  const arch = /arm64|aarch64/i.test(computer.arch) ? 'arm64' : /x86_64|amd64/i.test(computer.arch) ? 'x64' : '';
  const build = engine.builds[`${computer.os}-${arch}`];
  if (!build) { return null; }
  return { url: `https://github.com/ggml-org/llama.cpp/releases/download/${engine.version}/llama-${engine.version}-bin-${build[0]}`, sha256: build[1] };
}

export function readComputer(output: string): Computer {
  const values = Object.fromEntries(output.split(/\r?\n/).map((line) => line.split('=')).filter((pair) => pair.length === 2));
  const number = (name: string) => Number(values[name]) || 0;
  return { os: values.os ?? '', arch: values.arch ?? '', memory: number('memory'), free: number('free') };
}

const quantIn = (name: string) => name.match(/(?:^|[-_.])((?:UD-)?(?:I?Q\d+(?:_[A-Z0-9]+)*|BF16|F16|F32))$/i)?.[1]?.toUpperCase() ?? '';

/** What a repository offers, by size; parts of helpers that do not answer by themselves are left out. */
export function builds(entries: Entry[]): Build[] {
  const found = new Map<string, Build>();
  for (const { path, lfs } of entries) {
    const file = path.split('/').pop() ?? '';
    if (!/\.gguf$/i.test(file) || !lfs || /mmproj|imatrix/i.test(file) || /(^|\/)MTP\//i.test(path) || /^(mtp|dflash|draft)-/i.test(file)) { continue; }
    const name = file.replace(/\.gguf$/i, '').replace(/-\d{5}-of-\d{5}$/, '');
    const build = found.get(name) ?? { name, quant: quantIn(name), size: 0, parts: [] };
    build.parts.push({ path, size: lfs.size, sha256: lfs.oid });
    build.parts.sort((a, b) => a.path < b.path ? -1 : 1);
    build.size += lfs.size;
    found.set(name, build);
  }
  return [...found.values()].filter((build) => {
    const total = build.parts[0].path.match(/-of-(\d{5})\.gguf$/i);
    return !total || Number(total[1]) === build.parts.length;
  }).sort((a, b) => a.size - b.size);
}

export type Fit = 'good' | 'tight' | 'no' | 'disk';

/** The model, its context and the rest of the computer share the memory. */
export function fit(size: number, computer: Pick<Computer, 'memory' | 'free'>): Fit {
  const { memory, free } = computer, need = size * 1.1 + 2e9;
  if (memory && need > memory * 0.85) { return 'no'; }
  // the engine and the system need some of it too
  if (free && size + 2e9 > free) { return 'disk'; }
  return memory && need > memory * 0.65 ? 'tight' : 'good';
}

/** Four bits lose little and halve the size; a smaller one when that does not fit. */
export function best(all: Build[], computer: Pick<Computer, 'memory' | 'free'>): Build | null {
  const order = ['Q4_K_M', 'UD-Q4_K_M', 'UD-Q4_K_XL', 'Q4_K_S', 'UD-Q4_K_S', 'Q4_0', 'Q5_K_M', 'Q8_0'];
  const fits = all.filter((build) => ['good', 'tight'].includes(fit(build.size, computer)));
  for (const quant of order) {
    const build = fits.find((one) => one.quant === quant);
    if (build) { return build; }
  }
  // under three bits a model loses too much to be worth advising
  return fits.filter((build) => !/Q[12](?!\d)/.test(build.quant)).at(-1) ?? null;
}

/** A name that goes into a file name, a section of the engine's file and an agent's command line alike. */
export const modelID = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 80) || 'model';

/**
 * Claude Code speaks as the system in the middle of a conversation, which some templates answer with an error.
 * Null when the model's own template will do.
 */
export function mended(template: string): string | null {
  const made = template.replace(/\{\{-?\s*raise_exception\(\s*'System message must be at the beginning\.?'\s*\)\s*-?\}\}/g, "{{- '<|im_start|>system\\n' + content + '<|im_end|>\\n' }}");
  return made === template || !template.includes('<|im_start|>') ? null : made;
}

/** The engine's list of models. `folder` is where the downloads are, as the engine sees it. */
export function preset(models: Kept[], folder: string): string {
  const slash = folder.includes('\\') ? '\\' : '/';
  const place = (path: string) => folder + slash + path.split('/').join(slash);
  return models.map((model) => [
    `[${model.id}]`, `model = ${place(model.path)}`, `ctx-size = ${model.context}`, 'parallel = 1', 'sleep-idle-seconds = 900',
    ...(model.template ? [`chat-template-file = ${place(`templates/${model.id}.jinja`)}`] : []), '',
  ].join('\n')).join('\n');
}

export type Piece = { text: string; thought: string; tokens: number; speed: number; error: string };

/** Takes the engine's stream as it comes and hands over what each whole event says. */
export function reader(onPiece: (piece: Piece) => void): (text: string) => void {
  let rest = '';
  return (text) => {
    rest += text;
    const lines = rest.split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) { continue; }
      const event = JSON.parse(line.slice(5));
      const delta = event.choices?.[0]?.delta ?? {};
      onPiece({
        text: delta.content ?? '', thought: delta.reasoning_content ?? '',
        tokens: event.timings?.predicted_n ?? 0, speed: event.timings?.predicted_per_second ?? 0, error: event.error?.message ?? '',
      });
    }
  };
}

/** What the page shows of an answer: text and code by turns. */
export function blocks(text: string): { code: boolean; text: string }[] {
  return text.split(/^```[^\n]*\n?/m).map((part, index) => ({ code: index % 2 === 1, text: part.replace(/\n$/, '') })).filter((part) => part.text.trim() !== '');
}
