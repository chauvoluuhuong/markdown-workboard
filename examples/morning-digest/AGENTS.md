# Morning digest

A workboard kept by one scheduled teammate, Scout. Read `TEAMMATE.md` for the morning procedure. The general rules are the same as every workboard: one task per run, the task file is the truth, views are computed.

- A run is `tasks/<date>-morning-digest.md` with `kind: digest`, `date`, `articles`, `topics` (comma list), `state`, `needs_you`.
- The body is the digest itself: summaries grouped by topic, each ending with the `raw/<date>/<n>-<slug>.md` it came from.
- Failures: `state: blocked` and the reason in the body. A human reads the board, so never hide a failure in the log only.
