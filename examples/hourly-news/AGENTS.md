# Working on this workboard

This folder is a Markdown workboard: each task is a Markdown file that carries its own state. **The task files in `tasks/` are the source of truth.** Everything else (views, `portal.md`, `log.md`, any count) is computed from them and can be rebuilt. The full format: [SPEC.md](https://github.com/chauvoluuhuong/markdown-workboard/blob/main/SPEC.md).

## A task file

```markdown
---
id: 4
title: Take payments
state: doing
by: Codex
due: 2026-12-20
goal: Launch the course
after: 2, 3
---
**Done when:** a stranger pays by card and by transfer and gets access within a minute.

## Steps
- [x] Card checkout
- [ ] Bank transfer webhook — needs you: the API key
```

- The frontmatter is what code reads: one `key: value` per line. `id`, `title`, `state` are required.
- `state` is one of: `planning`, `ready`, `doing`, `to_check` (a human checks), `done`, `waiting` (on something outside), `blocked` (a problem to solve), `failed` (tried, did not work).
- Labels with a meaning: `by` (who), `due` (YYYY-MM-DD), `priority` (high, normal, low), `after` (ids this task waits on), `needs_you` (yes when a human must act), `goal`, `milestone`, `order`, `kind`, `date`, `topics` (comma list). Any other key is a free label.
- The body is the document. Checkboxes are steps; the first open one is "next".
- In the body, `{{field}}` shows a value of this task, `{{task 4}}` links task 4 with its state, `{{task 4.state}}` shows one field, `{{count state=doing}}` counts.

## How to work

1. Edit only the task you work on.
2. Start: set `state: doing` and `by: <you>`; write "Done when" if it is missing.
3. Work: tick steps, keep notes and links in the body. Put files you produce in `raw/` or `docs/` and link them.
4. Need a human: set `needs_you: yes` and say what you need in the next open step.
5. Finish: `state: to_check` when a human reviews, `done` only when told no review is needed. Could not do it: `failed` and the reason in the body.
6. Never type a number, a list of tasks or a status into a document when it can be computed: add a label and let a view or a placeholder show it.
7. New work: a new file with the next free id. Never reuse an id.
8. One line in `log.md` per change. The commands below write it for you.

## Commands

```
workboard list [state!=done] [sort:priority] [group:goal]
workboard new "<title>" by=<you> goal=<goal>
workboard set <id> state=to_check [key=-]     # - removes a field
workboard check                               # duplicate ids, unknown states, dangling after
```

Without the command, edit the files by hand: it is the same thing.

## Views

A view is a folder `views/<slug>/` with `index.html` and a `README.md` holding its `name:` (what the user sees in the selector, three words at most) and `description:` (one line). Read `VIEWS.md` before writing one. When a human asks a question in plain words ("what waits on me?"), write a view that answers it, then let them check it.

## This workboard

Scout, a scheduled teammate, scans the news every hour and writes one task per scan; `TEAMMATE.md` is its procedure.

- A scan is one task file with `kind: scan`, `date` (`YYYY-MM-DD HH:MM`), `summary` (the scan in one line), `articles` (how many are new), `topics` (comma list), `by: Scout`, `needs_you: no`.
- The body is what the scan found: one `- **headline** — two sentences` bullet per article, grouped by topic.
- While it scans the task is `state: doing`; it ends `done`, or `failed` with the reason in the body. A human reads the board, so never leave a failure only in the log.
- The `feed` view shows the scans newest first and marks the ones that land while the page is open.
