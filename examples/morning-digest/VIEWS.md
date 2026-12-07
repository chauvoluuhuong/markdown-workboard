# Writing a view

A view is one HTML file in `views/`. The app shows it in a sandbox with the data already loaded and calls your `onData(data)`. Nothing else is needed: no build, no imports, no fetch.

```html
<div id="out"></div>
<script>
function onData(d) {
  const groups = query(d.tasks, { filter: ['state!=done'], group: 'goal', sort: 'due' });
  out.innerHTML = groups.map(g => `<h3>${ui.esc(g.key)}</h3><div class="col">${g.tasks.map(ui.card).join('')}</div>`).join('');
}
</script>
```

## What you get

- `d.tasks` every task, with the frontmatter in `t.labels`, the body in `t.body`, and derived fields: `t.state`, `t.by`, `t.due`, `t.priority`, `t.after`, `t.waiting_on` (ids not done yet), `t.ready`, `t.steps {done, all}`, `t.next`, `t.needs_you`. `d.log` (lines, newest first), `d.goals`, `d.title`.
- `query(tasks, {filter, sort, group, order})` → `[{key, label, tasks}]`. Filters: `key=a,b`, `key!=a`. Sort: a field, `-field` for descending; `priority` and `order` sort by rank. A comma label (`topics: a, b`) puts a task in both groups.
- `val(task, 'field')` the string value of any field, derived ones included.
- `ui.card(t)` the task card, `ui.row(t, what?)` a list row, `ui.pill(state)`, `ui.bar(done, all)`, `ui.who(t)`, `ui.esc(s)`.
- `host.open(id)` opens a task; any element with `data-open="4"` does the same on click. `host.view(name)` goes to another view.
- CSS classes from the theme: `.cols .col .colh`, `.panel`, `.tiles .tile`, `.need`, `.goal`, `.pbar`, `.chip`, `.muted`, `.meta`. Colors as CSS variables: `--ok --warn --bad --accent --plan` and their `-soft` versions, `--line --surface --hover`.

## Rules

1. Read before you draw: a view answers one question a human asked ("what waits on me", "how far is each goal", "what did Scout bring this morning"). Name the file after the question.
2. Compute, never type: no number or task name hard-coded. If the data cannot answer the question, add a label to the tasks, do not fake it in the view.
3. Keep `ui.card` and `ui.row` for tasks so every view looks like one app; lay them out however the question needs.
4. Every task shown is clickable (`data-open`), so the human can check the source of truth.
5. A view only reads. Anything that must persist is a label on a task.
6. Start from a template when one is close: `workboard view list`, `workboard view add kanban my-name`.

## Embedding

`portal.md` (the front page) can embed a view with `{{view name}}`, the newest task of a kind with `{{latest kind=digest}}`, the log with `{{log 5}}`, and counts with `{{count state=doing}}`.
