# Docs map

| Document | For |
|---|---|
| [README.md](../README.md) | What it is, a 60-second start, the CLI and API, contributing. |
| [SPEC.md](../SPEC.md) | The format, v0.2: layout, task file, states, labels, derived fields, queries, placeholders, `log.md`, agent rules, the view contract. |
| [templates/AGENTS.md](../templates/AGENTS.md) | What an agent reads before working on a board (copied by `init`). |
| [templates/VIEWS.md](../templates/VIEWS.md) | How an agent writes a view (copied by `init`). |
| [templates/views/](../templates/views) | The eight view templates, each a folder with `index.html` and `README.md`. |
| [docs/live-updates.md](live-updates.md) | How a task change reaches an open view: `watch` → `onChange(data, changes)` → `{t:'data'}` → `onData`. |
| [docs/chorus.md](chorus.md) | How Chorus adopts the library: Portal, teammate page, "Create view", migration. |
| [examples/home-kitchen](../examples/home-kitchen) | A project board: goals, milestones, several agents, a custom view. |
| [examples/morning-digest](../examples/morning-digest) | A scheduled teammate: one task per run, `{{latest}}`, `raw/` files. |
| [examples/hourly-news](../examples/hourly-news) | A teammate that scans every hour: one task per scan, the `feed` view, runs marked new as they land. |
| [docs/proof/](proof) | Screenshots of the reference viewer on the three examples: the `home-kitchen` portal (dark) and a task (light), the `morning-digest` portal (light), the `hourly-news` `feed` view (light). |
| [CHANGELOG.md](../CHANGELOG.md) | Changes per version. |

When the format or the view contract changes, update `SPEC.md`, then `templates/AGENTS.md` and `templates/VIEWS.md` (and the copies in `examples/`), then `CHANGELOG.md`.
