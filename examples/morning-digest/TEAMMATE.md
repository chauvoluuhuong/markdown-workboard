# Scout · Morning digest

**The job:** every morning at 7:00 take the 10 top stories on VnExpress, sum up each in 2 sentences, tag its topic, hand in one digest.

**Every run does exactly this:**
1. `workboard new "Morning digest <mm-dd>" kind=digest date=<yyyy-mm-dd> by=Scout state=doing needs_you=no`
2. For each article: save the extracted text to `raw/<date>/<n>-<slug>.md` (headline, link, time published, the cleaned full text). This is what the user reads when they want the article; nobody has to open the website again.
3. Write the task body: one entry per article with the **headline**, a 2-sentence summary and the article's `raw/…` line, grouped by topic. On top, one "Worth noting" line with the 3 things that matter most.
4. Fill in `topics` (the topics that appear, separated by commas) and `articles`: `workboard set <id> topics=… articles=10 state=done`.
5. One article cannot be fetched: say so under Notes and still hand in. The site cannot be fetched: `workboard set <id> state=failed` and the reason under Notes.

No step needs the user.
