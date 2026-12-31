# Versions, updates and data

## Numbers

`version` in `app.json` is three numbers.

| Change | Raise |
| --- | --- |
| A fix nobody has to know about | the last: 1.2.3 → 1.2.4 |
| Something new | the middle: 1.2.4 → 1.3.0 |
| People must learn or set up something again, or an action that others call changed | the first: 1.3.0 → 2.0.0 |

Every published change raises it. The check here refuses a new commit with the old number, because people would see an update that says nothing.

## How a new version reaches people

VolkTerm looks once a day and when the apps panel opens. It shows the new version and an Update button. It never updates by itself.

- **An app from the catalog** moves to the commit listed here, after your pull request is merged; GitHub may serve the old list for a few minutes more. Pushing to your own repository changes nothing for them.
- **An app installed by address** moves to the last commit that touched its folder on that branch. Commits elsewhere in the repository are not new versions. An address with a commit in place of a branch never moves.

If the new version may do more, or its author changed, VolkTerm asks the person again and marks what is new. If they say no, the old version stays.

The files are replaced whole. Databases, the store, files, keys and the name the person gave the app stay. A job that runs at that moment starts over in the new version, so a job must be safe to repeat.

## A newer VolkTerm

`"volkterm": "1.5.43"` says the app needs that version or a later one. An older VolkTerm (from 1.5.43 on) says so and keeps the app it has. Versions before 1.5.43 do not know the field, so an app that uses something new should also check for it: `if (!volkterm.remind) …`.

## If a new version breaks something

Before each update VolkTerm (1.5.43 or later) keeps the version people have together with all its data. They go back with Data ▸ Go Back To in the app's menu, or `volktermctl app restore ID`, and the version they left is not offered again; your next one is. This is their way out, not a plan: test updates as below. What services keep in Docker is not copied.

## Data between versions

`migrate` takes one script for each version of the database and runs those this database has not seen:

```ts
await volkterm.db.migrate([
  // 1
  'CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)',
  // 2, added in 1.1.0
  'ALTER TABLE notes ADD COLUMN done INTEGER NOT NULL DEFAULT 0',
]);
```

- Add to the end. Never change, remove or reorder a published script: computers that ran it will not run it again.
- A script that fails leaves the database as it was, and VolkTerm copies a database with data before it changes it.
- An older version of the app refuses a database a newer one has changed. To undo a change, publish a new version with one more script.
- A value in `volkterm.store` may have been written by any earlier version. Read it with a default for what is missing.
- Do not change `data` between `workspace` and `global`, or the name of a database, after the first release: the app would look in another place and find nothing.

## Trying an update before you publish it

```sh
git worktree add ../before v1.0.0
volktermctl app install ../before
# use it, put some data in
volktermctl app install .
```

Then open the app and look at the data.

## Changing the name or the id

`name` can change in any version. People who gave the app a name of their own keep theirs. `id` cannot: another id is another app, without the data.
