# Dictation

Turns speech into text on your own computer and puts it into a terminal, for Claude Code, Codex or a shell. No account, no subscription, no internet after the first download.

## Start

1. Open it, choose the language, and press Download: about 35 MB, once for each language or group of them.
2. Press the red button and speak. The text appears as you go. When you stop, the whole recording is heard once more, which corrects much of it.
3. Read the text, correct it, choose the terminal and press **Insert**. The text goes there as one line and the terminal comes to the front. Enter stays yours.

**Insert as soon as I stop** saves the third step. A new recording goes after the text that is there.

**Text from a File** does the same with a recording of sound or video.

## When you mix languages

The model hears one language at a time. In Russian speech it writes “npm install” as it sounds. List such words under **Settings ▸ Words to listen for**, with commas between them: `npm install, git commit, Kubernetes`. It then hears them in any language, and other names and terms too.

## Languages

73, in 38 models. English, Russian and Ukrainian share one. Numbers on how well each is heard are on [TinyASR's page](https://huggingface.co/TelegramMessenger/TinyASR).

## What it asks for

| Permission | Why |
| --- | --- |
| The microphone | To hear you, from the red button to the second press. macOS asks once for VolkTerm itself |
| Terminals, and typing into them | To show the list and to insert the text. It never presses Enter |
| `huggingface.co`, `*.hf.co` | To download the models |

## What leaves your computer

Nothing but the download of a model. Neither sound nor text is sent anywhere. A recording is kept in memory until you stop; the last text stays in the app until you clear or insert it.

## What is inside

[TinyASR](https://github.com/dkaraush/tinyasr) by its authors, under the Apache License 2.0 (`tinyasr-LICENSE.txt`). `tinyasr.wasm` is their own file `web/tinyasr.wasm` at commit `388ffb2eb7d3ba39d9c6b39272f2d6a47b1dc454`, unchanged:

```
SHA-256 feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7
```

It runs as WebAssembly inside the app's page: it has no way to the files or the network. Each model is checked by its SHA-256 before use.

## Versions

- **1.0.0**: the first one.
