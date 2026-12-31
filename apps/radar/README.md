# SMM Radar

Watches the internet for people asking about what you make and shows the posts worth a reply. Your agent marks each post from 0 to 10 and, when you ask, drafts a reply. You edit it and post it yourself: the app publishes nothing.

It looks at Hacker News, Stack Overflow, GitHub issues, Bluesky, Lemmy, Habr, public Telegram channels and Google Alerts feeds. An alert for `your words site:reddit.com` brings Reddit.

## Start

Open it, press Set Up, and enter your phrases, one a line, and what you promote. The first look goes back a week and takes a few minutes; then it looks every half hour while VolkTerm runs.

A daily digest in Telegram is optional: make a bot with @BotFather and enter its token in Settings.

## What it asks for

| Permission | Why |
| --- | --- |
| Nine sites | The eight places it looks at, and `api.telegram.org` for the digest |
| Your agent | To mark posts and draft replies, on your subscription; up to 60 posts a look |
| Notifications | To say that there is something to reply to |
| Web addresses | To open a post in your browser |

## What leaves your computer

Your phrases go to the sites it searches. What you promote and the posts found go to your agent. The digest goes to your Telegram bot. Nothing goes to us. Posts, marks and drafts stay in a database on your computer, and VolkTerm keeps the bot's token.

## For pipelines and other apps

`volktermctl app call io.volkoff.radar/posts --input limit=5` gives the best new posts as text, `radar/mark --input url=… --input state=answered` marks one. `volktermctl mcp --app io.volkoff.radar` gives an agent the same and the app's database, after you agree.

## Versions

- **1.1.0**: an agent or a pipeline can mark a post answered or dismissed.
- **1.0.1**: named SMM Radar; starts with your own setup.
