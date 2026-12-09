# Writing a view

**A view is a folder `views/<slug>/` with two files: `index.html` (the view) and `README.md` (its name and description).** The name is what the user sees in the app's view selector. Never write a new view as a flat `views/<slug>.html`; when you change an old flat view, move it into its folder and add the README.

```
views/open-by-goal/
  index.html   the view
  README.md    ---
               name: Open by goal
               description: What is still open under each goal, soonest due first.
               ---
               (optional: more about the view, for the next agent)
```

- `<slug>`: short lowercase words with dashes, used in `{{view <slug>}}`.
- `name:`: three words at most, in the user's words ("Needs you", "Open by goal").
- `description:`: one line, the question the view answers.

The view answers one question a human asked. The app runs `index.html` in a sandbox with the data already loaded and calls your `onData(data, changes)`, again each time the board changes. No build, no imports, no network: the sandbox blocks every fetch.

```html
<!-- What is open, by goal, soonest first. -->
<div id="out"></div>
<script>
function onData(d) {
  const groups = query(d.tasks, { filter: ['state!=done'], group: 'goal', sort: 'due' });
  document.getElementById('out').innerHTML = groups.map(g =>
    `<h3>${ui.esc(g.key)}</h3><div class="col">${g.tasks.map(ui.card).join('')}</div>`).join('');
}
</script>
```

## What you get

- `d.tasks`: every task. `t.labels` is the frontmatter as written, `t.body` the Markdown. Ready to use: `t.id`, `t.title`, `t.state`, `t.by`, `t.due`, `t.priority`, `t.after`, and derived `t.waiting_on` (ids not done yet), `t.ready`, `t.steps {done, all}`, `t.next`, `t.needs_you`.
- `d.log` (lines of `log.md`, newest first), `d.goals` (distinct goal labels), `d.title`.
- `query(tasks, {filter, sort, group, order})` → `[{key, label, tasks}]`. Filters `key=a,b`, `key!=a`, `key!=` (has the field). Sort by a field, `-field` descending; `priority` and `order` sort by rank; tasks without the field go last. A comma label (`topics: a, b`) puts a task in both groups. Grouping by `state` keeps the empty main columns.
- `val(task, 'field')`: any field as a string, derived ones included (`steps` → `2/5`, `needs_you` → `yes`).
- `ui.card(t)` the task card, `ui.row(t, what?)` a list row, `ui.pill(state)`, `ui.bar(done, all)`, `ui.who(t)`, `ui.chips(t)`, `ui.esc(s)`.
- `changes`, the second argument of `onData`: what moved since the last call. `changes.added` and `changes.removed` are task ids, `changes.changed` is `[{id, fields, from?, to?}]` (`from` / `to` when the state moved). Empty on the first call. Use it to mark what just arrived; the `feed` template does. `d` is always the whole board, so a view that ignores `changes` is still right.
- `host.open(id)` opens a task; any element with `data-open="4"` does the same on click. `host.view(name)` goes to another view.
- Theme classes: `.cols .col .colh`, `.panel`, `.need`, `.goal`, `.pbar`, `.chip`, `.pill`, `.idchip`, `.empty`, `.muted`, `.meta`. Colors as CSS variables: `--ok --warn --bad --accent --plan` and their `-soft` versions, `--line --surface --hover --ink --muted`. Light and dark both follow the system.

## Rules

1. Read before you draw: read the tasks' labels and bodies, then draw what answers the question ("what waits on me", "how far is each goal", "what did Scout bring this morning"). Name the folder after the question, say it in the README's `description:` and in a comment on the first line of `index.html`.
2. Compute, never type: no number or task name hard-coded. If the data cannot answer the question, add a label to the tasks; do not fake it in the view.
3. Use `ui.card` and `ui.row` for tasks so every view looks like one app; lay them out however the question needs.
4. Every task shown is clickable (`data-open`), so the human can check the source.
5. A view only reads. Anything that must persist is a label on a task.
6. Escape every text you put in HTML with `ui.esc`.
7. Start from a template when one is close: `workboard view templates`, `workboard view add kanban my-slug` (copies the folder; then change its README).
8. Overwriting a view: keep the old `index.html` as `views/<slug>/.prev.html` first (one step back). `workboard check` reports a view folder without `index.html` or without a README `name:` and `description:`.

## Embedding

`portal.md` (the front page) can embed a view with `{{view <slug>}}`, the newest task of a kind with `{{latest kind=digest}}`, the last log lines with `{{log 5}}`, and counts with `{{count state=doing}}`.
