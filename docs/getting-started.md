# Getting started

You need VolkTerm and a text editor. Nothing else: VolkTerm translates TypeScript itself.

```sh
volktermctl app new notes --id com.example.notes --name Notes --author Ann --typescript
volktermctl app dev notes
volktermctl app open com.example.notes
```

`app new` writes a small list that works:

| File | What it is |
| --- | --- |
| `app.json` | Who the app is and what it may do |
| `index.html` | The page the tile shows |
| `app.ts` | Its script |
| `icon.png` | Its icon in the panel |
| `volkterm.d.ts` | Types of everything VolkTerm gives the page |
| `tsconfig.json` | Lets an editor check the script |

Change `app.ts` and save: the tile loads again. Right-click the page for the developer tools. In this mode the data is separate from an installed copy's.

## Using npm packages

Run `npm install` in the app's folder and import the package. `app dev` and `app install` put it into the page. For Vue, Svelte or another framework with a build of its own, set `"page": "dist/index.html"`, set Vite's `base: "./"` and keep `npx vite build --watch` running.

An app installed from GitHub or the catalog comes without `node_modules`, so an app that needs packages must have its built page committed, with the sources beside it.

## A web site as an app

```sh
volktermctl app new mail --site https://mail.example.com
```

This writes an app that opens the site in a browser tile.

## Trying it as others will

```sh
volktermctl app check notes
volktermctl app remove com.example.notes
volktermctl app install notes
```

`check` lists everything that is wrong. `remove` ends the development mode. `install` copies the app in after asking, as it will for everybody else.

Then read [how an app should look and behave](quality.md) and [how to publish it](../CONTRIBUTING.md).
