# Adopting markdown-workboard in Chorus

How Chorus replaces its Portal model (a JSON state variable plus a Markdown template, with revisions) with this library. This is a plan for the Chorus repository; nothing here changes Chorus by itself.

## What changes

| Today | With markdown-workboard |
|---|---|
| Portal state is a JSON variable (`state_set` / `state_get`). | State is the frontmatter of task files in the project's `tasks/`. |
| The Portal is a Markdown template rendered from that JSON. | The Portal is `portal.md`, rendered through `fill`, with views embedded. |
| Portal revisions (`portal_history`) keep every version. | The task files and their git history are the record. Views keep at most a one-step backup. |
| Layouts are fixed by the template. | Views are HTML files agents write to answer a question. |

## Reading

- The Portal reads the project's `tasks/` with `load(root)` and shapes it with `query(tasks, q)`. Counts, lists and boards come from labels, never from text typed into a document.
- Portal Markdown (`portal.md`, task bodies, `docs/*.md`) goes through `fill(markdown, task, tasks, link)` before Chorus's own Markdown renderer. Pass `link` so `{{task 4}}` points at Chorus's task route. Chorus handles the viewer forms itself: `{{view name}}`, `{{latest …}}`, `{{log N}}`.
- Views run in Chorus's existing sandbox: an iframe with `sandbox="allow-scripts"` and `srcdoc = viewDocument(viewHtml, snapshot(root))`. The document carries its own CSP (`VIEW_CSP`) and needs no network. Chorus listens for `{t:'open', id}` (open the task), `{t:'view', name}` and `{t:'size', h}` (set the frame height), and sends `{t:'data', data, changes}` to refresh a view without reloading it. `watch(root, (data, changes) => …)` tells Chorus when: it hands over the new board and what changed (`added`, `removed`, `changed` by task id, and the `files` touched). Chorus adds its own `data.schedule`, posts the message to every open frame of that board, and rebuilds a frame only when `changes.files` names its view file.

## Two places

1. **Project Portal** — the board of one project: its `tasks/`, `views/`, `portal.md`.
2. **Teammate page** — the page of one teammate (for example Scout). The same files, filtered to that teammate: `query(tasks, { filter: ['by=Scout'] })`, or the teammate's own folder when it keeps one. Its default views are `runs` (one bar per run) and `{{latest kind=…}}`; a teammate that runs many times a day (a scan every hour) gets `feed`, which marks the runs that land while the page is open.

## Views: agents first, a button for humans

- By default agents create views themselves: when a teammate starts a new kind of work, or a question comes up more than once, the agent that owns the work writes a view following `VIEWS.md`.
- Both places get a **Create view** button. It is the human's override: it opens a chat thread with the Conductor, using the portal skill, with the place as context (project or teammate, its root, the existing views) plus the user's ask in their words. The Conductor reads the tasks' labels and bodies, writes `views/<question>.html`, and shows it; the user reviews it in place.
- A view is a folder `views/<slug>/` with `index.html` and `README.md` (`name:`, `description:`); the board page's selector shows the names. When the Conductor overwrites a view, it keeps one backup (`views/<slug>/.prev.html`). One step back is enough: the view is derived, and the tasks hold the truth.

## Teammate runs are tasks

A scheduled teammate run is a task: `kind: run` (or a specific kind such as `digest`), `date`, `by: <teammate>`, a count label (`articles`, `items`), `state: done` or `failed` with the reason in the body. The run's output is the body. Files it fetched go in `raw/` and are linked from the body. The `runs` template and `{{latest kind=digest}}` work on that shape with no setup.

## Conductor and process prompts

Prompts that today paste Portal state into context ask for what they need instead:

- the Conductor's standing context: `query(tasks, parseQuery('state!=done sort:priority'))` and the tasks that need a human (`needs_you=yes state!=done`);
- a process step: the one task it works on (its file path), plus `waiting_on` for what blocks it.

Agents change state with `set` (or `workboard set`), which also writes the log line. They never write JSON state.

## Migration

A one-time converter, run per project:

1. Read the current JSON state (`state_get`) and the current Portal template.
2. Write one task file per item: `id`, `title`, `state` mapped to the eight states, known fields to labels (`by`, `due`, `goal`, …), notes to the body.
3. Write `portal.md` from the template, replacing hard-coded numbers and lists with `{{count …}}`, `{{task N}}` and `{{view …}}`.
4. Copy the templates the project needs into `views/`.
5. Run `check(load(root))`; fix what it reports.
6. Commit. From then on, git history is the record.

## What gets removed

- The JSON state variable and its tools (`state_set`, `state_get`).
- Portal revisions (`portal_history`) and their UI.
- Any code that renders the Portal from JSON.

What stays: Chorus's sandbox, its Markdown renderer, the Conductor and the portal skill (updated to write task files and views).
