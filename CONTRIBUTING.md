# Offering an app

## Before you start

- It works: you installed it with `volktermctl app install FOLDER` and used it.
- It meets the [checklist in AGENTS.md](AGENTS.md#checklist).
- Its code is in a public GitHub repository, readable, with an open source license.

## The request

Add one file, `catalog/ID.json`, named after your app's id:

```json
{
  "repository": "you/your-repository",
  "path": "apps/notes",
  "commit": "0123456789abcdef0123456789abcdef01234567"
}
```

`path` is the app's folder; leave it out when the app is the whole repository. `commit` is the full 40-character hash of the version you offer.

Open a pull request with that file. The check runs by itself and writes a summary: what the app may do, which sites it reaches, which programs it runs. You can run it yourself:

```sh
python3 tools/catalog.py check --only com.example.notes
```

## A new version

Raise `version` in your `app.json`, push, and open a pull request here that changes `commit`. The summary links to everything that changed since the listed version. People who installed the app see the new version after it is merged; what you push to your branch without that reaches nobody.

## What we look at

1. **It does what it says.** The description matches, and nothing is hidden from the person.
2. **It asks for no more than it needs.** Each permission, site, program and folder has a use you can point to.
3. **Data goes only where the person expects.** What leaves the computer, and where to, is in the README.
4. **The code can be read.** No obfuscated or minified code without its source; a built `dist` comes with the sources and the command that builds it.
5. **It is yours to publish.** The name, icon and libraries do not break anybody's rights, and the app does not pass itself off as somebody's official one.

We do not judge whether an app is needed, and small flaws do not stop it.

We say no to apps that collect data about the person without saying so, get around a site's sign-in or limits, send spam, mine cryptocurrency, load code from the internet at run time, or bring harm to somebody.

## If an app turns out to be harmful

It leaves the catalog, and VolkTerm turns it off on the computers that have it and says why.

## Apps in this repository

`apps/` holds VolkoffIO's own. Fixes are welcome: change the code and raise its `version` in the same pull request.
