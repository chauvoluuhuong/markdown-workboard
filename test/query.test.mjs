import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fill, matches, parseQuery, parseTask, query, resolve, serializeFrontmatter, val } from '../dist/index.js';

const T = (head, body = '') => parseTask(`tasks/${head.id}.md`, serializeFrontmatter({ title: `Task ${head.id}`, state: 'planning', ...head }, body));
const ids = groups => groups.flatMap(g => g.tasks.map(t => t.id));

const tasks = resolve([
  T({ id: '1', state: 'done', by: 'Claude', goal: 'Launch', due: '2026-12-10', priority: 'low', topics: 'a, b' }, '- [x] one\n- [x] two'),
  T({ id: '2', state: 'doing', by: 'Huong', goal: 'Launch', due: '2026-12-12', priority: 'high', topics: 'b' }, '- [x] one\n- [ ] two'),
  T({ id: '3', state: 'ready', by: 'Huong', goal: 'YouTube', due: '2026-12-16', after: '1', order: '2' }),
  T({ id: '4', state: 'to_check', by: 'Codex', goal: 'Launch', priority: 'high', order: '1', topics: 'c' }),
  T({ id: '5', state: 'blocked', by: 'Codex', due: '2026-12-01', after: '2' }),
]);

test('val: labels, derived fields and missing fields as strings', () => {
  const t = tasks[1];
  assert.equal(val(t, 'id'), '2');
  assert.equal(val(t, 'state'), 'doing');
  assert.equal(val(t, 'goal'), 'Launch');
  assert.equal(val(t, 'steps'), '1/2');
  assert.equal(val(t, 'needs_you'), 'no');
  assert.equal(val(tasks[3], 'needs_you'), 'yes');
  assert.equal(val(tasks[2], 'ready'), 'yes');
  assert.equal(val(tasks[4], 'waiting_on'), 'yes');
  assert.equal(val(t, 'nothing'), '');
  assert.equal(val(t, 'title'), 'Task 2');
});

test('matches: =, !=, several values, comma labels, empty value', () => {
  assert.ok(matches(tasks[0], 'state=done'));
  assert.ok(matches(tasks[0], 'state=doing,done'));
  assert.ok(!matches(tasks[0], 'state!=done'));
  assert.ok(matches(tasks[0], 'topics=a'), 'a comma label matches any of its values');
  assert.ok(!matches(tasks[4], 'goal!='), '`goal!=` keeps tasks that have a goal');
  assert.ok(matches(tasks[0], 'goal!='));
  assert.ok(matches(tasks[0], 'not a filter'), 'a filter that does not parse is ignored');
});

test('query: filters must all hold', () => {
  assert.deepEqual(ids(query(tasks, { filter: ['goal=Launch', 'state!=done'] })), [2, 4]);
  assert.deepEqual(ids(query(tasks, { filter: ['by=Huong,Codex', 'needs_you=yes'] })), [4, 5]);
});

test('query: no group gives one group with key ""', () => {
  const g = query(tasks);
  assert.equal(g.length, 1);
  assert.equal(g[0].key, '');
  assert.equal(g[0].tasks.length, 5);
});

test('query: sort by a field, -field descending, missing values last in both directions', () => {
  assert.deepEqual(ids(query(tasks, { sort: 'due' })), [5, 1, 2, 3, 4]);
  assert.deepEqual(ids(query(tasks, { sort: '-due' })), [3, 2, 1, 5, 4]);
});

test('query: sort priority by rank (high, normal, low) and order by number', () => {
  assert.deepEqual(ids(query(tasks, { sort: 'priority' })), [2, 4, 3, 5, 1]);
  assert.deepEqual(ids(query(tasks, { sort: '-priority' })), [1, 3, 5, 2, 4]);
  assert.deepEqual(ids(query(tasks, { sort: 'order' })), [4, 3, 1, 2, 5]);
});

test('query: sort is stable and does not change the input', () => {
  const before = tasks.map(t => t.id);
  query(tasks, { sort: '-id' });
  assert.deepEqual(tasks.map(t => t.id), before);
  assert.deepEqual(ids(query(tasks, { sort: '-id' })), [5, 4, 3, 2, 1]);
});

test('query: group by a comma label puts a task in every group', () => {
  const g = query(tasks, { group: 'topics' });
  assert.deepEqual(g.map(x => x.key), ['a', 'b', '—', 'c'], 'groups come in the order met');
  assert.deepEqual(g.find(x => x.key === 'b').tasks.map(t => t.id), [1, 2]);
  assert.deepEqual(g.find(x => x.key === '—').tasks.map(t => t.id), [3, 5], 'tasks without the field go in "—"');
});

test('query: group by state follows the state order, keeps the five main columns when empty', () => {
  const g = query(tasks.filter(t => t.id !== 3), { group: 'state' });
  assert.deepEqual(g.map(x => x.key), ['planning', 'ready', 'doing', 'to_check', 'done', 'blocked']);
  assert.deepEqual(g.map(x => x.label), ['Planning', 'Ready', 'Doing', 'To check', 'Done', 'Blocked']);
  assert.equal(g[0].tasks.length, 0);
  assert.equal(g[1].tasks.length, 0);
});

test('query: order puts named groups first, the rest follow in the order met', () => {
  const g = query(tasks, { group: 'by', order: ['Codex'] });
  assert.deepEqual(g.map(x => x.key), ['Codex', 'Claude', 'Huong']);
  const s = query(tasks, { group: 'state', order: ['done', 'doing'] });
  assert.deepEqual(s.map(x => x.key), ['done', 'doing', 'ready', 'to_check', 'blocked'], 'an explicit order drops the empty columns');
});

test('parseQuery: filters, sort:, group:, order:, quoted values', () => {
  assert.deepEqual(parseQuery('state=doing by=Scout sort:-due group:goal order:b,a'), { filter: ['state=doing', 'by=Scout'], sort: '-due', group: 'goal', order: ['b', 'a'] });
  assert.deepEqual(parseQuery('goal="Launch the course" state!=done'), { filter: ['goal=Launch the course', 'state!=done'] });
  assert.deepEqual(parseQuery('   '), { filter: [] });
});

test('fill: {{field}} of the task itself, derived fields, unknown left as written', () => {
  const t = tasks[1];
  assert.equal(fill('{{by}} · {{goal}} · {{steps}} · {{state}} · {{needs_you}} · {{nope}}', t, tasks), 'Huong · Launch · 1/2 · doing · no · {{nope}}');
  assert.equal(fill('{{by}}', null, tasks), '{{by}}', 'without a task, fields stay');
});

test('fill: {{task N}} links with the state, {{task N.field}} gives one value, unknown ids are marked', () => {
  assert.equal(fill('{{task 4}}', null, tasks), '[#4 Task 4](#task-4) [[to_check]]');
  assert.equal(fill('{{task 4}}', null, tasks, t => `/t/${t.id}`), '[#4 Task 4](/t/4) [[to_check]]');
  assert.equal(fill('{{task 2.by}} / {{task 2.steps}}', null, tasks), 'Huong / 1/2');
  assert.equal(fill('{{task 99}} {{task 99.state}}', null, tasks), '#99? ?');
});

test('fill: {{count …}} counts matches; viewer placeholders are left alone', () => {
  assert.equal(fill('{{count state=doing}} / {{count goal=Launch state!=done}} / {{count needs_you=yes}}', null, tasks), '1 / 2 / 2');
  assert.equal(fill('{{count group:topics}}', null, tasks), '5', 'a task in two groups counts once');
  assert.equal(fill('{{view kanban}} {{latest kind=digest}} {{log 5}}', tasks[0], tasks), '{{view kanban}} {{latest kind=digest}} {{log 5}}');
});
