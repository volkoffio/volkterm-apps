# app.json

```json
{
  "id": "com.example.notes",
  "name": { "en": "Notes", "ru": "Заметки" },
  "version": "1.0.0",
  "volkterm": "1.5.42",
  "author": { "name": "Ann", "url": "https://example.com" },
  "description": { "en": "Keeps short notes for each workspace.", "ru": "Хранит короткие заметки для каждого пространства." },
  "icon": "icon.png",
  "page": "index.html"
}
```

`volktermctl app check FOLDER` says everything that is wrong with it.

## Who it is

| Field | |
| --- | --- |
| `id` | A reverse domain in lowercase: letters, digits, `-` and dots. Never changes. `com.volkoffio.` is VolkTerm's own. |
| `name` | Up to 60 characters: a text, or one for each language. |
| `version` | Three numbers, such as `1.0.0`. |
| `volkterm` | The oldest VolkTerm the app runs in. The catalog requires it. VolkTerm 1.5.43 and later refuse an app that needs a newer one and keep the version they have. |
| `author` | `name`, and `url` if you like. |
| `description` | Up to 300 characters, as `name`. |
| `icon` | A square PNG, best 256×256 or larger; 512 KB at most in the catalog. |
| `guide` | A `.md` file in the folder that tells an agent what the app's data means. |
| `page` | The page of the tile, `index.html` unless said. |

## What it may do

The person reads all of this before the app is installed, and again when a new version asks for something else.

```json
"permissions": {
  "links": true,
  "network": ["api.example.com"],
  "notifications": true,
  "agent": true,
  "sessions": true,
  "conversations": true
}
```

| Permission | Gives |
| --- | --- |
| `links` | `volkterm.open`: a web address in the person's browser |
| `network` | `volkterm.fetch` to these sites, over https; 1 to 50 of them, `*.example.com` for subdomains |
| `notifications` | `volkterm.notify` and `volkterm.remind` |
| `agent` | `volkterm.agent.ask`: questions to the person's own Claude Code, without tools, on their subscription |
| `sessions` | `volkterm.sessions`: the terminals' names and folders, and opening a new one after asking |
| `conversations` | What was written in the terminals this app opened; needs `sessions` |
| `typing` | `volkterm.sessions.type`: one line typed into a terminal, without Enter; needs `sessions`. From VolkTerm 1.5.44 |
| `microphone` | `navigator.mediaDevices.getUserMedia({ audio: true })` in the tile, not in a job. From VolkTerm 1.5.44 |

Databases, the store and files in the app's own folder need no permission.

### Keys

```json
"keys": { "api": { "title": "API token", "host": "api.example.com" } }
```

VolkTerm asks the person for the key and keeps it. The page writes `{{key:api}}` in a request to that site and never sees the value.

### Folders

```json
"folders": { "project": { "title": "Project", "access": "write" } }
```

The person chooses the folder in the system's dialog. `access` is `read` unless said. With `"path": "~/.claude/skills"` the folder is named outright and shown before the install.

### Programs

```json
"commands": {
  "deploy": {
    "title": "Deploy",
    "run": ["bash", "{{app}}/deploy.sh", "{{version}}"],
    "input": { "version": "string" },
    "folder": "project",
    "confirm": true
  }
}
```

The page can run this program and no other. `run` is the program and each argument apart; no shell joins them, so what the page fills in stays one argument. `{{app}}` is the app's folder, `{{files}}` its own files, `{{folder:NAME}}` one of `folders`. Add `windows` with the same list for Windows, `timeout` (`30m` unless said), `terminal` for a program that asks the person something.

### Services

```json
"services": { "compose": "compose.yaml", "expose": { "api": 8080 }, "keep": false }
```

Programs in Docker, which the person must have. VolkTerm takes from the compose file only what it knows; `app check` names the rest. Use this only when a page cannot do the work: many people have no Docker.

### A program that stays up

```json
"programs": {
  "engine": {
    "title": "The engine",
    "run": ["{{downloads}}/engine/server", "--host", "127.0.0.1", "--port", "{{port}}"],
    "env": { "API_KEY": "{{token}}" },
    "ready": "/health"
  }
}
```

A server on this computer without Docker, since VolkTerm 1.5.44. VolkTerm chooses the port and a secret `{{token}}`, keeps both, and sends the token with every request as `Authorization: Bearer`; the token goes into `env` only. `ready` is the path that answers once the program can work. It starts with the first request and ends with VolkTerm. `windows` is the list for Windows. `{{downloads}}` is the folder of `volkterm.downloads`, also in `commands`.

## Data

```json
"data": { "main": "global", "store": "global", "files": "workspace" }
```

`main` is `volkterm.db`, `store` is `volkterm.store`, `files` is `volkterm.files`; other names are your own databases. `workspace`, the default, keeps separate data in each workspace; `global` keeps one for all.

## Work without a tile

```json
"background": "background.html",
"jobs": { "check": { "every": "30m" }, "digest": { "at": "09:00" } }
```

VolkTerm opens that page out of sight for each run, while VolkTerm runs and once the app has been opened. `every` takes `m`, `h` or `d`, five minutes at least. A run lasts 10 minutes at most.

## Work for others

```json
"actions": {
  "draft": {
    "title": "Write a draft",
    "input": { "topic": "string", "words": "number?" },
    "output": { "text": "string" }
  }
},
"uses": ["com.example.writer/draft"]
```

`actions` are what other apps, pipelines and `volktermctl app call` may ask of this app; the background page does them. Types are `string`, `number`, `boolean` and `list`; `?` marks one that may be left out. `uses` names the actions of others this app calls. `"confirm": true` asks the person each time.

## A web site

```json
"site": "https://www.example.com"
```

In place of the page and everything after it.
