# markdown-workboard

**markdown-workboard lets humans and agents work together on the same Markdown files by giving those files state.**

Each task is one Markdown file that carries its own state in its frontmatter (`state: doing`, who has it, what it waits for), so a human and an agent read and change the very same file. Everything else (views, counts, the front page, live updates) is computed from those files and never typed, so any of it can be thrown away and rebuilt.

![The reference viewer on the home-kitchen example](docs/proof/home-kitchen-portal-dark.png)

## Start in 60 seconds

```bash
npx @chauvoluuhuong/markdown-workboard init my-board
cd my-board
npx @chauvoluuhuong/markdown-workboard new "Write the landing page" by=Claude goal=Launch
npx @chauvoluuhuong/markdown-workboard serve      # http://127.0.0.1:4400
```

Installed in a project (`npm install @chauvoluuhuong/markdown-workboard`), the command is `workboard`.

`init` creates `tasks/`, four views, `portal.md`, `log.md`, `AGENTS.md` and `VIEWS.md`. The examples are in the repository, not in the npm package: clone it and try `workboard serve --root examples/home-kitchen` (a project), `examples/morning-digest` (a daily teammate) or `examples/hourly-news` (an hourly teammate with the live `feed` view).

## Three units

**Task** — `tasks/04-take-payments.md`. The frontmatter is what code reads; the body is the document.

```markdown
---
id: 4
title: Take payments
state: doing
by: Codex
due: 2026-12-20
goal: Launch the course
after: 2
---
**Done when:** a stranger pays by card and by transfer and gets access within a minute.

## Steps
- [x] Card checkout
- [ ] Bank transfer webhook — needs you: the API key
```

`id`, `title`, `state` are required. `state` is one of `planning`, `ready`, `doing`, `to_check`, `done`, `waiting`, `blocked`, `failed`. Other keys are labels; some have a meaning (`by`, `due`, `priority`, `after`, `needs_you`, `goal`, …). Checkboxes are steps. The library derives `steps`, `next`, `waiting_on`, `ready` and `needs_you`.

**View** — `views/needs-you/`: `index.html`, an HTML file that answers one question, and `README.md` with its `name:` and `description:`. The viewer runs it in a sandbox and calls its `onData(data)`; a host's selector shows its name.

**Portal** — `portal.md`. The front page, in Markdown, with live values: `{{count state=doing}}`, `{{task 4}}`, `{{view kanban}}`, `{{latest kind=digest}}`, `{{log 5}}`.

The full format is in [SPEC.md](SPEC.md).

## How agents work with it

An agent reads the board's `AGENTS.md`, then works on one task file at a time: it sets `state: doing` and `by`, ticks steps, writes notes in the body, sets `needs_you: yes` when it needs a person, and ends at `to_check` or `done`. One task is one file, so several agents never edit the same file. `workboard set` and `workboard new` also add a line to `log.md`.

When a person asks a question ("what waits on me?", "what did Scout bring this morning?"), the agent reads the tasks' labels and bodies and writes a view that answers it. The person reviews the view; the truth stays in the tasks.

## Add a view

From a template (`kanban`, `needs-you`, `goals`, `timeline`, `by-person`, `next-up`, `runs`, `feed`):

```bash
workboard view add kanban board
```

Or ask an agent to write one: it follows `VIEWS.md`. A view is a folder, for example `views/waits-on-me/`. Its `README.md`:

```markdown
---
name: Waits on me
description: What waits on me, soonest first.
---
```

Its `index.html` is plain HTML:

```html
<!-- What waits on me, soonest first. -->
<div id="out" class="panel"></div>
<script>
function onData(d) {
  const tasks = query(d.tasks, { filter: ['needs_you=yes', 'state!=done'], sort: 'due' })[0].tasks;
  document.getElementById('out').innerHTML = tasks.map(t => ui.row(t)).join('') || '<p class="empty">Nothing.</p>';
}
</script>
```

It shows in the viewer's sidebar by its name; `{{view waits-on-me}}` puts it in `portal.md`.

## CLI

```
workboard init [dir] [--views kanban,needs-you,…]
workboard new "<title>" [key=value…]
workboard set <id> key=value… [key=-]
workboard list [filter…] [sort:field] [group:field]
workboard check
workboard view list | view templates | view add <template> [slug]
workboard serve [--port 4400] [--host 127.0.0.1]
```

`--root <dir>` (or `WORKBOARD_ROOT`) picks the board; `--who <name>` (or `WORKBOARD_WHO`) signs the log.

## API

```ts
import { load, query, parseQuery, fill, set, create, check, snapshot, viewDocument } from '@chauvoluuhuong/markdown-workboard';

const tasks = load('.');                                   // read and resolve tasks/*.md
const open = query(tasks, { filter: ['state!=done'], group: 'goal', sort: 'due' });
const html = fill('Doing: {{count state=doing}}', null, tasks);
set('.', 'tasks/04-take-payments.md', { state: 'to_check' }, 'Codex');
```

| Export | Does |
|---|---|
| `load(root)`, `parseTask(file, src)`, `resolve(tasks)` | Read tasks and fill the derived fields. |
| `parseFrontmatter`, `serializeFrontmatter` | The `key: value` frontmatter, both ways. |
| `query(tasks, q)`, `parseQuery(s)`, `matches`, `val` | Filter, sort, group; the one-line query form. |
| `fill(markdown, task, tasks, link?)` | Replace `{{field}}`, `{{task N}}`, `{{task N.field}}`, `{{count …}}`. |
| `set(root, file, fields, who)`, `create(root, title, fields, body, who)`, `log(root, who, text)` | Write frontmatter, create a task, add a log line. |
| `check(tasks)` | Duplicate or missing ids, unknown states, bad dates, dangling `after`. |
| `snapshot(root)`, `viewDocument(html, data, {css})`, `runtimeScript()`, `VIEW_CSP` | Run views in your own host's sandbox. |
| `init(root, {views, portal})`, `writeView(root, slug, html, {name, description})`, `listViews(root)`, `viewFile(root, slug)`, `checkViews(root)`, `viewTemplates()` | Start a board; write a view as `views/<slug>/` keeping one `.prev.html` backup; list views with their name and description; report broken view folders. |
| `watch(root, (data, changes) => …)`, `diff(before, after)` | Hear every change of a board: the new data and what changed (`added`, `removed`, `changed` by task id, `files`). |
| `startServer({root, port})` | The reference viewer. |
| `STATES`, `LABEL`, `PRIORITIES`, types `Task`, `Query`, `Group`, `WorkboardData`, `ViewInfo`, `Changes` | Constants and types. |

No runtime dependency. Node 20 or later.

## Docs

[docs/map.md](docs/map.md) lists every document: the spec, the agent and view guides, how [Chorus](docs/chorus.md) adopts the library, and the changelog.

## Contributing

Setup:

```bash
git clone https://github.com/chauvoluuhuong/markdown-workboard
cd markdown-workboard
npm install
npm test          # builds, then runs node:test on dist/
node dist/cli.js serve --root examples/home-kitchen
```

Git flow: `main` is the only long-lived branch. Branch from it (`feat/…`, `fix/…`, `docs/…`), write [conventional commits](https://www.conventionalcommits.org), open a pull request, and merge when CI (typecheck and tests on Node 20 and 22) is green. A change to the file format or the view contract updates `SPEC.md` and `CHANGELOG.md` in the same pull request.

Working with an agent: agent instruction files for this repository (`CLAUDE.md`, a root `AGENTS.md`, `.claude/`) stay on your machine and are ignored by git. Point your agent at `SPEC.md` and `docs/map.md` to work on the library. To have an agent work on a board, point it at that board's `AGENTS.md`, for example with one line in your agent file: `Before touching tasks/, read ./AGENTS.md and follow it.`

Keep it small: no runtime dependency, a short view runtime, `ui.card` as the one task card, English docs.

## License

[Apache-2.0](LICENSE). See [NOTICE](NOTICE).
