# Writing a view

A view is one HTML file in `views/` that answers one question a human asked. The app runs it in a sandbox with the data already loaded and calls your `onData(data)`. No build, no imports, no network: the sandbox blocks every fetch.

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
- `host.open(id)` opens a task; any element with `data-open="4"` does the same on click. `host.view(name)` goes to another view.
- Theme classes: `.cols .col .colh`, `.panel`, `.need`, `.goal`, `.pbar`, `.chip`, `.pill`, `.idchip`, `.empty`, `.muted`, `.meta`. Colors as CSS variables: `--ok --warn --bad --accent --plan` and their `-soft` versions, `--line --surface --hover --ink --muted`. Light and dark both follow the system.

## Rules

1. Read before you draw: read the tasks' labels and bodies, then draw what answers the question ("what waits on me", "how far is each goal", "what did Scout bring this morning"). Name the file after the question and say it in a comment on the first line.
2. Compute, never type: no number or task name hard-coded. If the data cannot answer the question, add a label to the tasks; do not fake it in the view.
3. Use `ui.card` and `ui.row` for tasks so every view looks like one app; lay them out however the question needs.
4. Every task shown is clickable (`data-open`), so the human can check the source.
5. A view only reads. Anything that must persist is a label on a task.
6. Escape every text you put in HTML with `ui.esc`.
7. Start from a template when one is close: `workboard view list`, `workboard view add kanban my-name`.

## Embedding

`portal.md` (the front page) can embed a view with `{{view name}}`, the newest task of a kind with `{{latest kind=digest}}`, the last log lines with `{{log 5}}`, and counts with `{{count state=doing}}`.
