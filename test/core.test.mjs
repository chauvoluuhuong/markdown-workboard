import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, parseFrontmatter, parseTask, resolve, serializeFrontmatter } from '../dist/index.js';

const task = (head, body = '') => parseTask(`tasks/${head.id}.md`, serializeFrontmatter(head, body));

test('frontmatter: parse key/value lines and the body', () => {
  const { head, body } = parseFrontmatter('---\nid: 4\ntitle: Take payments\nstate: doing\n---\n# Body\n');
  assert.deepEqual(head, { id: '4', title: 'Take payments', state: 'doing' });
  assert.equal(body, '# Body\n');
});

test('frontmatter: no block means empty head and the whole text as body', () => {
  assert.deepEqual(parseFrontmatter('just text'), { head: {}, body: 'just text' });
});

test('frontmatter: round-trip keeps order, values and the body, including values that need quotes', () => {
  const head = {
    id: '7', title: 'Mail: SPF and DKIM', state: 'waiting', quoted: '"hello" she said', single: "'kept'",
    padded: ' leading space', inner: 'say "hi" twice', empty: '', unicode: 'Bếp Nhà · 料理', url: 'https://x.y/a?b=c#d',
  };
  const body = '**Done when:** it works.\n\n- [ ] one\n';
  const src = serializeFrontmatter(head, body);
  const back = parseFrontmatter(src);
  assert.deepEqual(back.head, head);
  assert.equal(back.body, body);
  assert.deepEqual(Object.keys(back.head), Object.keys(head));
  // a second round is byte-identical
  assert.equal(serializeFrontmatter(back.head, back.body), src);
});

test('frontmatter: hand-written quotes are removed; JSON escapes are read', () => {
  const { head } = parseFrontmatter('---\na: "x: y"\nb: \'single\'\nc: "tab\\there"\nd: plain "inside" quotes\n---\n');
  assert.deepEqual(head, { a: 'x: y', b: 'single', c: 'tab\there', d: 'plain "inside" quotes' });
});

test('frontmatter: an empty value is written as `key:`', () => {
  assert.match(serializeFrontmatter({ id: '1', note: '' }, ''), /^---\nid: 1\nnote:\n---\n$/);
});

test('parseTask: required fields, defaults and understood labels', () => {
  const t = task({ id: '3', title: 'Film', state: 'nonsense', priority: 'urgent', after: '1, 2, x', by: 'Huong', due: '2026-12-16', goal: 'Launch' });
  assert.equal(t.id, 3);
  assert.equal(t.state, 'planning', 'unknown state falls back to planning');
  assert.equal(t.priority, 'normal', 'unknown priority falls back to normal');
  assert.deepEqual(t.after, [1, 2]);
  assert.equal(t.by, 'Huong');
  assert.equal(t.labels.goal, 'Launch');
  assert.equal(t.file, 'tasks/3.md');
});

test('parseTask: title falls back to the file name', () => {
  assert.equal(parseTask('tasks/09-landing.md', '---\nid: 9\n---\n').title, '09-landing');
});

test('parseTask: steps count checkboxes, next is the first open one without its " — note"', () => {
  const t = task({ id: '1', title: 'x', state: 'doing' }, [
    '- [x] Card checkout', '* [X] QR', '  - [ ] Bank webhook — waiting on the key', '- [ ] Later', '- not a step', '```', 'text', '```',
  ].join('\n'));
  assert.deepEqual(t.steps, { done: 2, all: 4 });
  assert.equal(t.next, 'Bank webhook');
});

test('parseTask: an empty checkbox is a placeholder: not a step, and next does not read the following line', () => {
  const t = task({ id: '1', title: 'x', state: 'doing' }, '- [ ] \n- [ ] Real step\n- [x]\n');
  assert.deepEqual(t.steps, { done: 0, all: 1 });
  assert.equal(t.next, 'Real step');
});

test('parseTask: needs_you label wins over the guess', () => {
  assert.equal(task({ id: '1', title: 'x', state: 'doing', needs_you: 'yes' }).needs_you, true);
  assert.equal(task({ id: '1', title: 'x', state: 'blocked', needs_you: 'no' }).needs_you, false);
  assert.equal(task({ id: '1', title: 'x', state: 'blocked', needs_you: 'false' }).needs_you, false);
});

test('parseTask: needs_you guess from the state and from the next step', () => {
  for (const state of ['waiting', 'blocked', 'to_check']) assert.equal(task({ id: '1', title: 'x', state }).needs_you, true, state);
  for (const state of ['planning', 'ready', 'doing', 'done', 'failed']) assert.equal(task({ id: '1', title: 'x', state }).needs_you, false, state);
  assert.equal(task({ id: '1', title: 'x', state: 'doing' }, '- [ ] Approve the copy — needs you').needs_you, true);
  assert.equal(task({ id: '1', title: 'x', state: 'doing' }, '- [ ] Anh duyệt — chờ anh').needs_you, true);
});

test('resolve: waiting_on lists ids from after that are not done; ready needs none and planning/ready state', () => {
  const tasks = resolve([
    task({ id: '1', title: 'a', state: 'done' }),
    task({ id: '2', title: 'b', state: 'doing' }),
    task({ id: '3', title: 'c', state: 'planning', after: '1' }),
    task({ id: '4', title: 'd', state: 'ready', after: '1, 2' }),
    task({ id: '5', title: 'e', state: 'planning', after: '99' }),
    task({ id: '6', title: 'f', state: 'doing' }),
  ]);
  const by = Object.fromEntries(tasks.map(t => [t.id, t]));
  assert.deepEqual(by[3].waiting_on, []);
  assert.equal(by[3].ready, true);
  assert.deepEqual(by[4].waiting_on, [2]);
  assert.equal(by[4].ready, false);
  assert.deepEqual(by[5].waiting_on, [99], 'a missing task counts as not done');
  assert.equal(by[6].ready, false, 'doing is not ready even with nothing to wait on');
  assert.equal(by[1].ready, false, 'done is not ready');
});

test('check: reports duplicate and missing ids, missing title, unknown state and priority, bad due, dangling and self after', () => {
  const tasks = resolve([
    parseTask('tasks/a.md', '---\nid: 1\ntitle: A\nstate: doing\n---\n'),
    parseTask('tasks/b.md', '---\nid: 1\ntitle: B\nstate: doing\n---\n'),
    parseTask('tasks/c.md', '---\ntitle: C\nstate: doing\n---\n'),
    parseTask('tasks/d.md', '---\nid: 4\nstate: started\npriority: urgent\ndue: next week\nafter: 1, 42, 4\n---\n'),
  ]);
  const out = check(tasks).join('\n');
  assert.match(out, /tasks\/b\.md: id 1 is also used by tasks\/a\.md/);
  assert.match(out, /tasks\/c\.md: missing or invalid id/);
  assert.match(out, /tasks\/d\.md: missing title/);
  assert.match(out, /tasks\/d\.md: unknown state "started"/);
  assert.match(out, /tasks\/d\.md: unknown priority "urgent"/);
  assert.match(out, /tasks\/d\.md: due should be YYYY-MM-DD/);
  assert.match(out, /tasks\/d\.md: after 42 names no task/);
  assert.match(out, /tasks\/d\.md: waits on itself/);
  assert.doesNotMatch(out, /after 1 names/);
  assert.equal(check(resolve([parseTask('tasks/a.md', '---\nid: 1\ntitle: A\nstate: done\n---\n')])).length, 0);
});
