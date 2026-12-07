# Changelog

## Unreleased

- `init(root, {views, portal})` exported (the CLI uses it); `writeView` keeps one `.prev` backup; `listViews`, `viewTemplates`, `templatesDir`.
- `create` claims its id with an exclusive file, so two writers at once never get the same id.
- `viewDocument(html, data, {css})`: a host's CSS after the theme.
- `runs` template: a thin strip, one bar a day for 14 days (done, failed, doing pulsing, none); `data.schedule` (type `Schedule`), set by a host that runs the board on a schedule, names the next run.
- Rendering never fails a whole file: `fill(…, {problems})` resolves each placeholder alone (a failing one stays as ⚠`{{…}}` and its reason goes to `problems`); `safely` does the same for a host's own placeholders; a task file without a closed frontmatter loads with `problem` (and `check` reports it, `ui.card` marks it); a view that throws shows its error in its own frame.

## 0.1.0 — 2026-12-07

First version.

- Format v0.1 ([SPEC.md](SPEC.md)): one Markdown file per task with a `key: value` frontmatter; required `id`, `title`, `state`; eight states; understood labels; derived `steps`, `next`, `waiting_on`, `ready`, `needs_you`.
- Core: `load`, `parseTask`, `resolve`, `check`, `parseFrontmatter` / `serializeFrontmatter`, `query` / `parseQuery`, `fill` (`{{field}}`, `{{task N}}`, `{{task N.field}}`, `{{count …}}`), `set` / `create` / `log`, `watch`.
- Views: `snapshot`, `viewDocument`, `runtimeScript`, `VIEW_CSP`; a small runtime (`query`, `val`, `ui`, `host`, `data-open`) for sandboxed HTML views.
- Reference viewer (`workboard serve`): sidebar, `portal.md` with `{{view}}` / `{{latest}}` / `{{log}}` / `{{count}}`, task pages, views in sandboxed frames, live reload, light and dark.
- CLI `workboard` / `markdown-workboard`: `init`, `new`, `set`, `list`, `check`, `view list|add`, `serve`.
- Templates: kanban, needs-you, goals, timeline, by-person, next-up, runs; `AGENTS.md`, `VIEWS.md`, `portal.md`.
- Examples: `home-kitchen` (a project) and `morning-digest` (a scheduled teammate).
- No runtime dependency; Node 20 or later.
