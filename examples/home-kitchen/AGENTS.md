# Working on this workboard

This folder is a Markdown workboard. **The task files are the source of truth.** Everything else (views, this portal, the log, any count) is computed from them and can be rebuilt.

## The one rule

One task = one file in `tasks/`. Edit only the task you work on. Never write a number, a list of tasks or a status into a document by hand when it can be computed: use a label on the task and let a view show it.

## A task file

```
---
id: 4
title: Take payments
state: doing            planning | ready | doing | to_check | done | waiting | blocked | failed
by: Codex               who works on it
due: 2026-12-20
goal: Launch the course labels are free: goal, milestone, priority (high|normal|low), after (ids), order, kind, topics…
after: 2, 3             this task waits for #2 and #3
needs_you: no           say yes when a human must act; absent = guessed from state and the next step
---
**Done when:** a stranger pays by card and by transfer and gets access within a minute.

## Steps
- [x] Card checkout
- [ ] Bank transfer webhook — needs you: the SePay key
```

The frontmatter is layer 1: what code reads. The body is layer 2: the document, for humans and agents. Checkboxes count as steps; the first open one is "next". `{{field}}` in the body shows a frontmatter value; `{{task 4}}` links another task; `{{count state=doing}}` counts.

## How to work

- Start: set `state: doing`, `by: <you>`; write "Done when" if it is missing.
- Work: tick steps, keep notes and links in the body. Put files you produce next to the task (`raw/`, `docs/`) and link them.
- Need a human: set `needs_you: yes` and say what you need in the next open step.
- Finish: set `state: to_check` (a human checks) or `done` when told no check is needed. Never mark done on your own if the task says a human reviews.
- Log one line in `log.md` per change (`workboard set` does it for you).
- New work: `workboard new "<title>" by=<you> goal=<goal>` or copy a task file; never reuse an id.

## Commands

`workboard list`, `workboard set <id> state=done`, `workboard new "<title>" key=value`, `workboard check`. If the command is not installed, edit the files: it is the same thing.

## Views

Views live in `views/*.html`; read `VIEWS.md` before writing one. A human may ask for a view in plain words: write the file, open it, and let them check it.
