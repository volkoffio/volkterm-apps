const en = {
  welcome: 'Speak, and the text appears here. Everything happens on this computer: your voice goes nowhere, and it works without the internet.',
  language: 'Language', variant: 'Form', get: (size: string) => `Download · ${size}`, getting: 'Downloading', cancel: 'Cancel', failed: 'It did not work',
  needs: 'The model for this language is not here yet. It is downloaded once.',
  record: 'Record', stop: 'Stop', finishing: 'Listening again to the whole recording…', waking: 'Getting ready…', reading: (part: string) => `Reading the file: ${part}`,
  hint: 'Press the button and speak', place: 'What you say appears here. You can correct it.',
  insert: 'Insert', into: 'Into the terminal', none: 'no terminals', auto: 'Insert as soon as I stop', enter: 'Enter stays yours: read the text in the terminal and press it.',
  copy: 'Copy', copied: 'Copied', clear: 'Clear', restore: 'Bring Back', file: 'Text from a File…', fileHint: 'A recording of sound or video',
  words: 'Words to listen for', wordsHint: 'Names and terms it would not guess, with commas between them: npm install, git commit, Kubernetes. They matter most when you mix languages.',
  settings: 'Settings', models: 'Models on this computer', remove: 'Remove',
  denied: 'The microphone is not allowed. On a Mac, allow it for VolkTerm in System Settings ▸ Privacy & Security ▸ Microphone; on Windows, in Settings ▸ Privacy & security ▸ Microphone.',
  missing: 'There is no microphone.', lost: 'The microphone went away.', silent: 'No speech was heard.', unreadable: 'This file has no sound that can be read.', old: 'Dictation needs VolkTerm 1.5.44 or later.',
};

const ru: typeof en = {
  welcome: 'Говорите, и здесь появится текст. Всё происходит на этом компьютере: голос никуда не уходит, интернет не нужен.',
  language: 'Язык', variant: 'Вариант', get: (size) => `Скачать · ${size}`, getting: 'Скачивается', cancel: 'Отменить', failed: 'Не получилось',
  needs: 'Модели для этого языка ещё нет. Она скачивается один раз.',
  record: 'Записать', stop: 'Остановить', finishing: 'Слушаю запись целиком ещё раз…', waking: 'Готовлюсь…', reading: (part) => `Читаю файл: ${part}`,
  hint: 'Нажмите кнопку и говорите', place: 'Здесь появится то, что вы скажете. Текст можно поправить.',
  insert: 'Вставить', into: 'В терминал', none: 'нет терминалов', auto: 'Вставлять сразу после остановки', enter: 'Enter остаётся за вами: прочитайте текст в терминале и нажмите его.',
  copy: 'Скопировать', copied: 'Скопировано', clear: 'Очистить', restore: 'Вернуть', file: 'Текст из файла…', fileHint: 'Запись звука или видео',
  words: 'Слова, которые надо слышать', wordsHint: 'Имена и термины, о которых не догадаться, через запятую: npm install, git commit, Kubernetes. Важнее всего, когда вы смешиваете языки.',
  settings: 'Настройки', models: 'Модели на этом компьютере', remove: 'Удалить',
  denied: 'Микрофон не разрешён. На Mac разрешите его для VolkTerm: Системные настройки ▸ Конфиденциальность и безопасность ▸ Микрофон. В Windows: Параметры ▸ Конфиденциальность и защита ▸ Микрофон.',
  missing: 'Микрофона нет.', lost: 'Микрофон отключился.', silent: 'Речи не слышно.', unreadable: 'В этом файле нет звука, который можно прочитать.', old: 'Для «Диктовки» нужен VolkTerm 1.5.44 или новее.',
};

export let t = en, language = 'en';

export function speak(now: string): void {
  language = now;
  t = now.startsWith('ru') ? ru : en;
  document.documentElement.lang = t === ru ? 'ru' : 'en';
}

export const megabytes = (bytes: number) => new Intl.NumberFormat(language, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 }).format(bytes / 1e6);
export const percent = (part: number) => new Intl.NumberFormat(language, { style: 'percent' }).format(part);

/** The language's own name in the reader's language. */
export function nameOf(code: string): string {
  const name = new Intl.DisplayNames([language], { type: 'language' }).of(code) ?? code;
  return name[0]!.toLocaleUpperCase(language) + name.slice(1);
}
