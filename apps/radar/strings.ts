const en = {
  language: 'English', radar: 'SMM Radar',
  digest: (count: number) => `SMM Radar: ${count} ${count === 1 ? 'post' : 'posts'} to reply to`,
  found: (count: number) => `${count} new posts to reply to`,
  nothing: 'SMM Radar: nothing new to reply to',
  new: 'To reply', answered: 'Answered', dismissed: 'Not relevant', low: 'Low marks', waiting: 'Not read yet',
  open: 'Open', draft: 'Draft a Reply', drafting: 'Writing…', again: 'Write Again', copy: 'Copy', copied: 'Copied', back: 'Move Back',
  refresh: 'Look Now', looking: 'Looking…', settings: 'Settings', done: 'Done',
  last: (when: string) => `looked ${when}`, never: 'not looked yet',
  intro: 'Tell it what you make and the words people use when they look for such a thing. It then watches the places you choose, your agent marks the posts it finds, and you see those worth a reply. It never posts anything itself.',
  setUp: 'Set Up',
  empty: 'Nothing here.', first: 'The first look takes a few minutes: it goes back a week.',
  noAgent: 'There is no Claude Code command in Settings ▸ Agents, so the posts have no marks.',
  agent: 'The agent gave no marks',
  phrases: 'Phrases', phrasesHint: 'One a line. A post must have every word, close together; “quotes” around the line ask for it exactly.',
  about: 'What you promote', aboutHint: 'The agent marks posts and drafts replies by it. Write only what is true.',
  sources: 'Where to look', channels: 'Telegram channels', channelsHint: 'Public ones, a name a line.',
  feeds: 'Google Alerts feeds', feedsHint: 'google.com/alerts ▸ Deliver to: RSS feed, an address a line. This is the way to Reddit: make an alert for “tmux site:reddit.com”.',
  least: 'Hide marks under', bot: 'Daily digest in Telegram', botHint: 'Make a bot with @BotFather, enter its token here, write anything to the bot and press Find the Chat. It comes at 9:00.',
  token: 'Enter the Token…', tokenKept: '✓ The token is kept', remove: 'Remove', find: 'Find the Chat', chat: 'Chat', noChat: 'Nobody wrote to the bot yet.', test: 'Send Now', sent: 'Sent',
};

type Strings = typeof en;

const plural = (count: number, one: string, few: string, many: string) =>
  count % 10 === 1 && count % 100 !== 11 ? one : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? few : many;

const ru: Strings = {
  language: 'Russian', radar: 'SMM-радар',
  digest: (count) => `SMM-радар: ${count} ${plural(count, 'пост', 'поста', 'постов')}, где стоит ответить`,
  found: (count) => `${count} ${plural(count, 'новый пост', 'новых поста', 'новых постов')}, где стоит ответить`,
  nothing: 'SMM-радар: новых постов для ответа нет',
  new: 'Ответить', answered: 'Отвечено', dismissed: 'Не подходит', low: 'Низкая оценка', waiting: 'Не прочитано',
  open: 'Открыть', draft: 'Черновик ответа', drafting: 'Пишу…', again: 'Написать заново', copy: 'Скопировать', copied: 'Скопировано', back: 'Вернуть',
  refresh: 'Проверить сейчас', looking: 'Ищу…', settings: 'Настройки', done: 'Готово',
  last: (when) => `проверено ${when}`, never: 'ещё не проверялось',
  intro: 'Опишите, что вы делаете и какими словами люди ищут подобное. Приложение будет следить за выбранными местами, ваш агент оценит найденные посты, и вы увидите те, под которыми стоит ответить. Само оно ничего не публикует.',
  setUp: 'Настроить',
  empty: 'Здесь пусто.', first: 'Первая проверка занимает несколько минут: она смотрит за неделю назад.',
  noAgent: 'В Настройках ▸ Агенты нет команды Claude Code, поэтому посты остаются без оценок.',
  agent: 'Агент не поставил оценки',
  phrases: 'Фразы', phrasesHint: 'По одной в строке. В посте должны быть все слова, рядом друг с другом; строка в "кавычках" ищется точно.',
  about: 'Что продвигаете', aboutHint: 'По этому тексту агент оценивает посты и пишет черновики. Пишите только правду.',
  sources: 'Где искать', channels: 'Telegram-каналы', channelsHint: 'Публичные, по имени в строке.',
  feeds: 'Ленты Google Alerts', feedsHint: 'google.com/alerts ▸ «Доставка: RSS-канал», по адресу в строке. Так же ищется Reddit: создайте оповещение «tmux site:reddit.com».',
  least: 'Скрывать оценки ниже', bot: 'Ежедневная сводка в Telegram',
  botHint: 'Создайте бота через @BotFather, введите здесь его токен, напишите боту что угодно и нажмите «Найти чат». Сводка приходит в 9:00.',
  token: 'Ввести токен…', tokenKept: '✓ Токен сохранён', remove: 'Удалить', find: 'Найти чат', chat: 'Чат', noChat: 'Боту ещё никто не написал.', test: 'Отправить сейчас', sent: 'Отправлено',
};

let current: Strings = en;
let locale = 'en';

/** The language is known. */
export const ready = new Promise<void>((done) => volkterm.onUpdate(({ language }) => {
  locale = language;
  current = language.startsWith('ru') ? ru : en;
  done();
}));

export function t<Key extends keyof Strings>(key: Key, ...values: Strings[Key] extends (...values: infer Values) => string ? Values : []): string {
  const text: string | ((...values: any[]) => string) = current[key];
  return typeof text === 'string' ? text : text(...values);
}

export function ago(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60_000), format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (minutes < 60) return format.format(-minutes, 'minute');
  return minutes < 1440 ? format.format(-Math.round(minutes / 60), 'hour') : format.format(-Math.round(minutes / 1440), 'day');
}
