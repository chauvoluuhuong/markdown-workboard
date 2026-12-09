# Scout · Hourly news scan

**The job:** at the top of every hour scan the news sites, take the articles that are new since the last scan, sum up each in 2 sentences, hand in one scan.

**Every run does exactly this:**
1. `workboard new "News scan <hh>:00" kind=scan date="<yyyy-mm-dd hh:00>" by=Scout state=doing needs_you=no`
2. Write the task body: one line per article, `- **headline** — 2-sentence summary`, grouped by topic.
3. Fill in the result: `workboard set <id> summary="<one line: what matters most this hour>" articles=<how many are new> topics=<the topics> state=done`.
4. Nothing new: still hand in, with `articles=0` and `summary="Nothing new"`.
5. The site cannot be fetched: `workboard set <id> state=failed` and the reason under Notes.

No step needs the user.
