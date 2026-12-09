# Markdown Workboard — Specification v0.2

**Humans and agents work together on the same Markdown files because each file carries its own state; everything else is computed from the files.**

A task is one Markdown file. Its frontmatter is the state code reads (layer 1); its body is the document people and agents read (layer 2). The task files are the only source of truth. Views, the portal, the log and every count are derived from them and can be rebuilt at any time.

## 1. Layout

```
<root>/
  tasks/*.md     one file per task — the source of truth
  views/<slug>/  one view: index.html + README.md (name, description); computed, can be deleted and rewritten
  portal.md      the front page (optional)
  log.md         one line per change, newest first (optional, a courtesy)
  AGENTS.md      how agents work on this board
  VIEWS.md       how to write a view
  docs/, raw/    free documents that tasks link to (optional)
```

Only `tasks/` is truth. A file's name does not matter to the library (`NN-slug.md` is the convention); tasks are read in file-name order. One task = one file, so agents working on different tasks never write the same file.

## 2. Task file

```markdown
---
id: 4
title: Take payments
state: doing
by: Codex
due: 2026-12-20
goal: Launch the course
priority: high
after: 2, 3
---
**Done when:** a stranger pays by card and by transfer and gets access within a minute.

## Steps
- [x] Card checkout
- [ ] Bank transfer webhook — needs you: the API key
```

### Frontmatter

- Starts on the first line with `---` and ends at the next `---` line.
- One `key: value` per line. A key starts with a letter or `_` and holds letters, digits, `_`, `-`. The value is the rest of the line, trimmed. Lines that do not match are ignored.
- A value in double quotes is a JSON string (escapes allowed). A value in single quotes is taken as written, without the quotes. Writers quote only when needed: the value starts or ends with a space, starts with a quote, or holds a line break.
- No nesting. A list is a comma-separated value (`topics: a, b`).
- Writers keep the key order and never touch the body.

### Required fields

| Field | Meaning |
|---|---|
| `id` | Positive integer, unique on the board. Never reused. |
| `title` | One line. Falls back to the file name when missing (and `check` reports it). |
| `state` | One of the eight states below. Unknown or missing reads as `planning` (and `check` reports it). |

### States

| State | Meaning |
|---|---|
| `planning` | Being shaped; not ready to start. |
| `ready` | Can start now. |
| `doing` | Someone (`by`) works on it now. |
| `to_check` | Work is finished; a human checks it before it is done. |
| `done` | Finished and accepted. |
| `waiting` | Paused on something expected from outside the board: a reply, a key, a date. |
| `blocked` | Cannot continue until a problem is solved; the body says which. |
| `failed` | Tried and did not succeed; the body says why. Retrying is a new task or a move back to `ready`. |

### Understood labels

Every other key is a free label: it is kept, shown and can be filtered, sorted and grouped on. These have a meaning:

| Label | Meaning |
|---|---|
| `by` | Who works on it: a person or an agent. |
| `due` | `YYYY-MM-DD`. |
| `priority` | `high`, `normal` (default) or `low`. Sorts by rank. |
| `after` | Comma-separated ids this task waits on. |
| `needs_you` | `yes` when a human must act. Anything but `no`, `false`, `0` reads as yes. When absent it is guessed (see below). |
| `goal` | The outcome the task serves. A goal is done when all its tasks are done. |
| `milestone` | A checkpoint; the timeline groups by it. |
| `order` | A number for manual order. Missing sorts as 999. |
| `kind` | The sort of task, e.g. `run` or `digest` for scheduled work. |
| `date` | The date of a run. `{{latest}}` sorts by it. |
| `topics` | A comma-separated list. |

### Derived fields

Computed on read, never written back:

| Field | Value |
|---|---|
| `steps` | `{done, all}`: checkboxes with text in the body (`- [ ] …`, `- [x] …`, `*` too, indented too). An empty `- [ ]` is a placeholder, not a step. |
| `next` | Text of the first open checkbox, without a trailing ` — note`. |
| `waiting_on` | Ids from `after` whose task is not `done`. An id with no task counts as not done. |
| `ready` | `waiting_on` is empty and the state is `planning` or `ready`. |
| `needs_you` | The label when present; otherwise true when the state is `waiting`, `blocked` or `to_check`, or the raw next step says "needs you" / "waiting for you" (or the Vietnamese "cần anh", "chờ anh", "cần bạn", "chờ bạn"). |

## 3. Queries

`query(tasks, {filter, sort, group, order})` returns `[{key, label, tasks}]`.

- **filter**: a list; every filter must hold. `key=a,b` keeps tasks whose value is a or b; `key!=a` drops them. A comma label matches on any of its values. `key!=` keeps tasks that have the field, `key=` those that do not. A filter that does not parse is ignored.
- **sort**: a field; `-field` for descending. `priority` sorts by rank, `order` and `id` as numbers, `state` in state order, anything else as text. Tasks without the field go last in both directions. The sort is stable.
- **group**: a field. A comma label puts the task in each of its groups; a task without the field goes in `—`. Grouping by `state` returns the five main columns (`planning` … `done`) even when empty, then `waiting`, `blocked`, `failed` when they have tasks; labels are the state names.
- **order**: group keys to put first; the other groups follow in the order met.
- Without `group` there is one group with key `''`.

One-line form (used by `{{count}}`, `{{latest}}` and the CLI): `state=doing goal="Launch the course" sort:-due group:goal order:a,b`. Quote a value that has spaces.

`val(task, field)` gives any field as a string: `needs_you`, `ready`, `waiting_on` as `yes`/`no`; `steps` as `done/all`; labels as written.

## 4. Placeholders

In task bodies, `portal.md` and `docs/*.md`:

| Form | Result |
|---|---|
| `{{field}}` | A field of this task (labels and derived fields). Left as written outside a task. |
| `{{task 4}}` | `[#4 Title](#task-4) [[state]]`: a link and the state. Unknown id: `#4?`. |
| `{{task 4.state}}` | One field of task 4. Unknown id: `?`. |
| `{{count state=doing}}` | How many tasks match the query; a task counts once. |

A placeholder that cannot be resolved never stops the rest of the file: it stays as written after a `⚠` mark and the reason is reported to the reader. A task file whose frontmatter is missing or not closed is still listed, with its problem.

Viewer forms, in `portal.md` only: `{{view <slug>}}` embeds the view `<slug>` (§7); `{{latest kind=digest}}` shows the body of the newest matching task (by `date`, unless the query sorts); `{{log 5}}` shows the last lines of `log.md`. Unknown placeholders are left as written, so a host can add its own.

Two marks a viewer renders inside Markdown: `[[doing]]` (any state) as a pill and `[[progress 3/5]]` as a bar.

## 5. log.md

```
# Log

Newest first. One line per change, written by whoever made it.

- 2026-12-07 14:02 · Codex · #4 Take payments: state doing → to_check
```

Each entry: `- YYYY-MM-DD HH:MM · <who> · <text>`, local time, newest first after the header. The log is a courtesy for readers and may be lost without harm; the task files and their git history are the record.

## 6. Rules for agents

1. The task files are the truth. Edit only the task you work on, and only through its frontmatter and its body.
2. Start: `state: doing`, `by: <you>`; write "Done when" if it is missing.
3. Work: tick steps; keep notes and links in the body; put produced files in `raw/` or `docs/` and link them.
4. Need a human: `needs_you: yes` and say what you need in the next open step.
5. Finish: `to_check` when a human reviews, `done` only when told no review is needed. Could not do it: `failed` with the reason.
6. Never type a number, a list of tasks or a status into a document when it can be computed: add a label and let a view or a placeholder show it.
7. New work is a new file with the next free id. Never reuse an id.
8. Add one line to `log.md` per change (`workboard set` and `workboard new` do it).
9. Views only read. Anything that must persist is a label on a task.

## 7. Views

A view answers one question a human asked. It is written by an agent (or copied from a template).

**Files.** A view is a folder `views/<slug>/`:

- `index.html`: the view.
- `README.md`: frontmatter with `name:` (what a host's view selector shows, three words at most) and `description:` (one line: the question it answers); the body may say more.

`<slug>` starts with a letter, digit or `_` and holds letters, digits, `_`, `-`, `.`; it names the view in `{{view <slug>}}`. A flat `views/<slug>.html` still works, with the slug as its name and no description; when both exist the folder is used. Names starting with `.` are not views: a host that overwrites a view keeps the old `index.html` as `views/<slug>/.prev.html` (one step back). `checkViews(root)` (and `workboard check`) report a folder without `index.html`, a README missing or without `name:` / `description:`, a name over three words, and a slug that is both a file and a folder. `listViews(root)` gives `{slug, name, description, file}` for each view.

**Host contract.** The host runs the file in `<iframe sandbox="allow-scripts">` (no `allow-same-origin`) whose document is built by `viewDocument(html, data)`:

1. CSP `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:` — the view can fetch nothing.
2. The theme CSS, the runtime script and `window.__DATA__ = data`, inline.
3. The view file as written.

After `DOMContentLoaded` the runtime calls the view's global `onData(data, changes)`, and again for every `{t:'data', data, changes?}` message, then reports its height. `changes` says what moved since the data the view had before: empty on the first call and when the host sends none.

**Globals.** `query`, `val`, `matches`, `parseQuery`, `STATES`, `LABEL`; `ui.esc`, `ui.pill(state)`, `ui.bar(done, all)`, `ui.who(task)`, `ui.chips(task)`, `ui.card(task)`, `ui.row(task, what?)`; `host.open(id)`, `host.view(name)`. Any element with `data-open="<id>"` opens that task on click.

**Messages.** View to host: `{t:'open', id}`, `{t:'view', name}`, `{t:'size', h}`. Host to view: `{t:'data', data, changes?}`, `{t:'size?'}` (asks for the height again).

**Data.**

```ts
interface WorkboardData { title: string; tasks: Task[]; log: string[]; goals: string[]; schedule?: Schedule }
// schedule: set by a host that runs the board on a schedule: { on, total, next?, next_text?, last?: { at, result, text? }, text }
interface Task {
  file: string; id: number; title: string; state: State;
  labels: Record<string, string>;            // the frontmatter as written
  by: string; due: string; priority: 'high' | 'normal' | 'low'; after: number[];
  waiting_on: number[]; ready: boolean; steps: { done: number; all: number }; next: string; needs_you: boolean;
  body: string;                               // the Markdown under the frontmatter
}
```

**Changes.** `watch(root, onChange)` calls `onChange(data, changes)` whenever a file of the board changes (dot files excepted). A host passes both on to its open views in `{t:'data', data, changes}`.

```ts
interface Changes {
  added: number[];                            // ids of task files that are new
  removed: number[];                          // ids of task files that are gone
  changed: { id: number; fields: string[]; from?: State; to?: State }[];   // labels that differ (and `body`); from/to when the state moved
  files: string[];                            // files touched, relative to the board; a view or portal.md here means: rebuild the frame
}
```

`data` is always the whole board, so a view may ignore `changes` and draw again from `data`. A task whose `id` changes is one `removed` and one `added`.

`title` is the first `# heading` of `portal.md` (or the folder name); `log` holds the entries without `- `, newest first; `goals` the distinct `goal` labels in the order met.

**Rules.** A view answers one question; computes everything from the data and types no number or task name; uses `ui.card` / `ui.row` for tasks; makes every task it shows clickable; reads only.

## 8. Versions

This is v0.2 (v0.1 had flat `views/<name>.html` only). While the version is 0.x, a change to the file format or the view contract bumps the minor version and is listed in `CHANGELOG.md`.
