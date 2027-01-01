import { ask, models } from './local.ts';

volkterm.onAction(async (_name, input) => {
  const here = (await models()).filter((model) => model.ready), wanted = String(input.model ?? '').toLowerCase();
  const model = wanted ? here.find((one) => one.id.toLowerCase().includes(wanted)) : here[0];
  if (!model) { throw new Error(here.length ? `no model ${wanted}; there are ${here.map((one) => one.id).join(', ')}` : 'no model is downloaded yet'); }
  let text = '';
  await ask(model.id, [{ role: 'user', text: String(input.prompt) }], false, (piece) => { text += piece.text; });
  return { text: text.trim(), model: model.id };
});
