# Working with agents

An app can be used by an AI as well as by a person. VolkTerm 1.5.43 or later serves any app over MCP:

```sh
claude mcp add notes -- volktermctl mcp --app com.example.notes
codex mcp add notes -- volktermctl mcp --app com.example.notes
```

The agent gets a tool for each of the app's `actions`, and three for its databases: `data_schema`, `data_read`, `data_change`. An app does nothing for this, and does it well with three things.

**Actions for what matters.** An action keeps the app's rules; SQL goes past them. Offer one for each thing an agent would do often: add, find, change the state. Give them titles that say what happens and fields with plain names, and set `"confirm": true` on what publishes, pays or deletes.

**A guide to the data.** Name a file in `app.json`:

```json
"guide": "DATA.md"
```

Say what the tables and states mean, which action to prefer, and what must change together. The agent reads it when it connects. Do not write orders in it that go beyond the app's data.

**A page that notices.** Read again in `volkterm.onDataChange`, and do not write back what you remember without checking that it is still so: keep a number in each row and raise it with every change.

## What the person sees

They are asked before the first reading and before the first change. The app's menu takes the permission back. Before an agent changes data, VolkTerm keeps a copy, once an hour, and Data ▸ Go Back To returns it.

Without MCP the same is `volktermctl app call ID/ACTION` and `volktermctl app query ID "SELECT …"`.
