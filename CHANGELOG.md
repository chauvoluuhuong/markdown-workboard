# Changelog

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
