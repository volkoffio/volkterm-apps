# VolkTerm apps

Mini-apps for [VolkTerm](https://github.com/volkoffio/volkterm): small tools that live in a tile beside your terminals and keep their data on your computer.

**[See the catalog](https://github.com/volkoffio/volkterm-apps/tree/catalog)**

## Install one

In VolkTerm 1.5.43 or later, open the apps panel and click an app under Catalog, or:

```sh
volktermctl app catalog
volktermctl app install io.volkoff.radar
```

In an earlier version, install by address:

```sh
volktermctl app install https://github.com/volkoffio/volkterm-apps/tree/main/apps/radar
```

VolkTerm shows what the app may do and installs it once you agree. New versions appear in the panel with an Update button; your data stays.

## Write one

```sh
volktermctl app new notes --id com.example.notes --typescript
volktermctl app dev notes
volktermctl app open com.example.notes
```

That is a working app: change a file and the tile shows it at once.

- [Getting started](docs/getting-started.md)
- [app.json, field by field](docs/manifest.md)
- [What a page can call](docs/api.md)
- [How an app should look and behave](docs/quality.md)
- [Versions, updates and data](docs/versions.md)
- [Working with agents](docs/agents.md)
- [AGENTS.md](AGENTS.md): the same rules for Claude Code, Codex and other agents. Give your agent this repository's address and say what app you want.

## Offer yours

Your code stays in your own repository; here you add one small file that names it. See [CONTRIBUTING.md](CONTRIBUTING.md).

## What "reviewed" means

Every version in the catalog was checked by a program and read by a person before it was listed, and VolkTerm installs exactly that commit. This finds much, not everything: VolkTerm still shows you what an app may do, and you decide. Report a harmful app as [SECURITY.md](SECURITY.md) says.

The code here is under the [MIT License](LICENSE). Apps in other repositories have licenses of their own.
