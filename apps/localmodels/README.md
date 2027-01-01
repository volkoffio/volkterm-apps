# Local Models

Runs language models from [Hugging Face](https://huggingface.co) on your own computer. Pick one that fits, press Download, and talk to it, or start Claude Code or Codex on it.

## Start

Open it. It looks at your computer's memory and disk and offers models that fit; the search finds others, and takes a model's address too. The first download brings the engine as well, about 20–35 MB. A download goes on with the tile closed and continues after a break.

Then **Chat** talks to the model, and **Start an Agent** opens a terminal with Claude Code or Codex that this model answers in place of your subscription. A small model makes more mistakes than the ones you are used to: read what it changes.

## What it needs

- A Mac with Apple silicon, or Windows or Linux with 64 bits.
- Memory: about the size of the model and 2 GB more.
- A model in the GGUF format. Pictures, video and voice need other engines, so such models are not offered.

A model that is not used for 15 minutes leaves the memory. The engine stops with VolkTerm.

## What it asks for

| Permission | Why |
| --- | --- |
| `huggingface.co`, `*.hf.co` | To search for models and download them |
| `github.com`, `release-assets.githubusercontent.com` | To download the engine, [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT), from its own releases |
| The command `system` | To read the kind of the computer, its memory and free disk |
| The command `unpack` | To unpack the engine |
| The program `engine` | The engine itself |
| Terminals | To start an agent; you are asked each time |
| Web addresses | To open a model's page |

The engine's version is fixed here, and both it and every model are checked by their SHA-256 before use.

## What leaves your computer

Your search words go to Hugging Face, and it and GitHub see that you download. What you write to a model, and what it answers, stays here: chats are in a database on your computer. An agent started on a local model still has its own tools, which can reach the network as always.

## For pipelines and agents

`volktermctl app call io.volkoff.localmodels/ask --input prompt=…` answers with the first model you have, or with the one whose name has `--input model=…` in it.

## Versions

- **1.0.0**: the first one.
