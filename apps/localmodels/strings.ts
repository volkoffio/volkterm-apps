const en = {
  mine: 'My Models', find: 'Find a Model', settings: 'Engine',
  intro: 'A model runs on this computer: what you write to it goes nowhere, and it works without the internet. Pick one that fits, and it is ready to talk or to work for Claude Code and Codex.',
  start: 'A good start', search: 'Search Hugging Face, or paste a model’s address', popular: 'Popular now', results: 'Found', nothing: 'No models in the GGUF format found. Others do not run in this engine.',
  sizes: 'Other Sizes', get: 'Download', getting: 'Downloading', speedOf: (size: string) => `${size}/s`, left: (time: string) => `${time} left`, pause: 'Pause', resume: 'Continue', cancel: 'Cancel', again: 'Try Again',
  good: 'fits', tight: 'tight: close other apps', no: 'needs more memory', disk: 'no room on the disk', have: 'downloaded', room: (free: string) => `Free on the disk: ${free}.`,
  purpose: ['The strongest: agents and code', 'Strong for its size: questions and code', 'For everyday questions and small jobs', 'Quick, for a computer with little memory', 'Tiny: to see how it works'],
  gated: 'Its author asks for a sign-in on Hugging Face, which this app has not got.', page: 'Page',
  chat: 'Chat', agent: 'Start an Agent', remove: 'Remove', removeAsk: (size: string) => `Remove? ${size} will be free`, keep: 'Keep', context: 'Memory for the conversation', tokens: (n: number) => `${n / 1024}K tokens`,
  contextHint: 'More takes more of the computer’s memory. An agent needs 64K at least.',
  back: 'Back', write: 'Write to the model', send: 'Send', stop: 'Stop', fresh: 'New Chat', think: 'Think first', thinking: 'Thinking…', thought: 'What it thought', waking: 'The model reads. The first time it takes longer: it has to be loaded into memory.', speed: (n: string) => `${n} tokens a second`,
  copy: 'Copy', copied: 'Copied',
  agentIntro: 'The agent works as usual, but this model answers it, not your subscription. A small model makes more mistakes: read what it changes.',
  which: 'Agent', folder: 'Folder', choose: 'Choose…', noFolder: 'home folder', go: 'Start', small: 'This model has less than 64K for the conversation; the agent’s own instructions take most of it.', noAgents: 'Claude Code and Codex are not on this computer.',
  engineState: { stopped: 'The engine is off', starting: 'The engine is starting…', running: 'The engine is on', failed: 'The engine stopped' },
  engineNone: 'The engine comes with the first model.', engineGet: 'Getting the engine', unpacking: 'Unpacking the engine', turnOff: 'Turn Off', turnOn: 'Turn On', log: 'Log',
  engineAbout: 'llama.cpp, free software under the MIT license. It holds one model in memory and lets it go after 15 minutes without work. It answers this computer only.',
  noEngine: 'There is no build of the engine for this computer. It runs on Macs with Apple silicon, and on Windows and Linux with 64 bits.',
  about: (gb: string) => `Memory: ${gb}.`, offline: 'Hugging Face did not answer', used: (size: string) => `Models take ${size}.`,
  first: 'No model here yet.', failed: 'It did not work',
};

type Strings = typeof en;

const ru: Strings = {
  mine: 'Мои модели', find: 'Найти модель', settings: 'Движок',
  intro: 'Модель работает на вашем компьютере: то, что вы ей пишете, никуда не уходит, и интернет ей не нужен. Выберите подходящую, и с ней можно говорить или дать на ней поработать Claude Code и Codex.',
  start: 'С чего начать', search: 'Поиск на Hugging Face или адрес модели', popular: 'Популярные сейчас', results: 'Найдено', nothing: 'Моделей в формате GGUF не нашлось. Другие в этом движке не работают.',
  sizes: 'Другие размеры', get: 'Скачать', getting: 'Скачивается', speedOf: (size) => `${size}/с`, left: (time) => `осталось ${time}`, pause: 'Пауза', resume: 'Продолжить', cancel: 'Отменить', again: 'Повторить',
  good: 'подходит', tight: 'впритык: закройте лишние программы', no: 'не хватит памяти', disk: 'не хватит места на диске', have: 'скачана', room: (free) => `Свободно на диске: ${free}.`,
  purpose: ['Самая сильная: для агентов и кода', 'Сильная для своего размера: вопросы и код', 'Для повседневных вопросов и небольших задач', 'Быстрая, для компьютера, где мало памяти', 'Крошечная: посмотреть, как это работает'],
  gated: 'Автор даёт её только после входа на Hugging Face, а приложение входить туда не умеет.', page: 'Страница',
  chat: 'Поговорить', agent: 'Запустить агента', remove: 'Удалить', removeAsk: (size) => `Удалить? Освободится ${size}`, keep: 'Оставить', context: 'Память на разговор', tokens: (n) => `${n / 1024} тыс. токенов`,
  contextHint: 'Чем больше, тем больше памяти компьютера занято. Агенту нужно не меньше 64 тысяч.',
  back: 'Назад', write: 'Напишите модели', send: 'Отправить', stop: 'Остановить', fresh: 'Заново', think: 'Сначала подумать', thinking: 'Думает…', thought: 'О чём думала', waking: 'Модель читает. В первый раз дольше: ей нужно загрузиться в память.', speed: (n) => `${n} токенов в секунду`,
  copy: 'Скопировать', copied: 'Скопировано',
  agentIntro: 'Агент работает как обычно, но отвечает ему эта модель, а не ваша подписка. Маленькая модель ошибается чаще: проверяйте, что она меняет.',
  which: 'Агент', folder: 'Папка', choose: 'Выбрать…', noFolder: 'домашняя', go: 'Запустить', small: 'У модели меньше 64 тысяч токенов на разговор, и почти всё займут инструкции самого агента.', noAgents: 'На компьютере нет ни Claude Code, ни Codex.',
  engineState: { stopped: 'Движок выключен', starting: 'Движок запускается…', running: 'Движок работает', failed: 'Движок остановился' },
  engineNone: 'Движок скачается вместе с первой моделью.', engineGet: 'Скачивается движок', unpacking: 'Движок распаковывается', turnOff: 'Выключить', turnOn: 'Включить', log: 'Журнал',
  engineAbout: 'llama.cpp, свободная программа с лицензией MIT. Держит в памяти одну модель и выгружает её через 15 минут без дела. Отвечает только этому компьютеру.',
  noEngine: 'Для этого компьютера сборки движка нет. Он работает на маках с Apple silicon и на 64-битных Windows и Linux.',
  about: (gb) => `Память: ${gb}.`, offline: 'Hugging Face не отвечает', used: (size) => `Модели занимают ${size}.`,
  first: 'Здесь пока нет моделей.', failed: 'Не получилось',
};

let language = 'en';
export let t: Strings = en;
/** True when the texts are others now. */
export function speak(next: string): boolean {
  if (next === language) { return false; }
  language = next;
  t = next.startsWith('ru') ? ru : en;
  return true;
}
export const gb = (bytes: number) => new Intl.NumberFormat(language, { style: 'unit', unit: bytes < 1e9 ? 'megabyte' : 'gigabyte', maximumFractionDigits: bytes < 1e10 && bytes >= 1e9 ? 1 : 0 }).format(bytes / (bytes < 1e9 ? 1e6 : 1e9));
export const time = (seconds: number) => new Intl.NumberFormat(language, { style: 'unit', unit: seconds < 90 ? 'second' : seconds < 5400 ? 'minute' : 'hour', maximumFractionDigits: 0 }).format(Math.max(1, seconds / (seconds < 90 ? 1 : seconds < 5400 ? 60 : 3600)));
export const count = (n: number) => new Intl.NumberFormat(language, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
