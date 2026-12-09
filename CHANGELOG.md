# Changelog

## 0.2.0 — unreleased

- **A view is a folder** `views/<slug>/` with `index.html` and `README.md` (`name:` for a host's selector, `description:` one line). Flat `views/<slug>.html` keeps working (name = slug); the folder wins when both exist. Format and view contract v0.2 ([SPEC.md](SPEC.md) §7).
- `listViews(root)` returns `{slug, name, description, file}` (was a list of names). New: `viewFile(root, slug)`, `checkViews(root)`, type `ViewInfo`.
- `writeView(root, slug, html, {name, description})` writes the folder form, keeps one `views/<slug>/.prev.html`, makes or updates the README, and moves a flat view into its folder.
- `init` and `workboard view add` copy template folders; the templates and examples ship as folders with READMEs. `workboard view list` lists the board's views; `view templates` the templates; `workboard check` also checks the views.
- The reference viewer names views by their README and shows the description.
- `watch(root, onChange)` now calls `onChange(data, changes)`: the board as views receive it and what changed since the last call (`Changes`: `added`, `removed`, `changed` with `fields` and `from` / `to`, `files`). Dot files no longer count as changes. `diff(before, after)` is exported.
- View contract: `onData(data, changes)`; the host message is `{t:'data', data, changes?}`. Views that take one argument work as before.
- Reference viewer: a task change updates the open views in place (no reload) and patches the page around them; other changes still reload.
- `watch` stops by itself, without a last report, when the board folder goes away.
- The examples are in English; the README opens with what the library is for.
- `feed` template and the `hourly-news` example: a teammate that scans every hour, runs newest first with their headlines, the day as a strip of hours, runs marked new as they land.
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
