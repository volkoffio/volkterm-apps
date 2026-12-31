# How an app should look and behave

**It belongs in the tile.** Take the text and background colors from `onUpdate` and make the others from them:

```css
.muted { color: color-mix(in srgb, currentColor 60%, transparent); }
.card { border: 1px solid color-mix(in srgb, currentColor 20%, transparent); }
```

An accent of your own is fine if it reads on both dark and light. Use `system-ui` for text and at least 12 pixels for anything one has to read.

**It works in a narrow tile.** People split their windows. At 320 pixels nothing is cut off and nothing scrolls sideways.

**Empty is not broken.** A first start says what the app does and what to press. A list with nothing in it says why.

**It says what is going on.** What takes over a second shows that it works. What fails says what failed, in words, with a way to try again. What was read from the network says when.

**It works by keyboard.** Real `button`, `input` and `a` elements, visible focus, Return to confirm and Escape to close.

**It forgives.** Deleting has an undo or a question. What a person typed survives a reload of the page.

**It speaks the person's language.** Take `language` from `onUpdate`, keep all texts in one file, and fall back to English. Dates and numbers go through `Intl`.

**It is quiet.** Notify about what the person waits for, once. The number on the icon goes away when they have seen it.

**It costs little.** No timers while `document.hidden` is true. No polling more often than the data changes. Ask the agent only when the person will use the answer.

## README of an app

What it does and for whom, with a picture. Why it needs each permission. What leaves the computer, and where it goes. How to get the keys it asks for. What changed in each version.
