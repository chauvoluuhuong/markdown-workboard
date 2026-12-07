import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { create, init, listViews, load, snapshot, viewDocument, viewTemplates, writeView } from '../dist/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-host-'));

test('init: makes the layout once, never overwrites, takes the views and portal asked for', () => {
  const root = tmp();
  const made = init(root, { views: ['kanban', 'runs', 'nope'], portal: '# Mine\n\n{{view runs}}\n' });
  assert.deepEqual(made.sort(), ['AGENTS.md', 'VIEWS.md', 'log.md', 'portal.md', 'views/kanban.html', 'views/runs.html']);
  assert.ok(fs.existsSync(path.join(root, 'tasks')));
  assert.equal(fs.readFileSync(path.join(root, 'portal.md'), 'utf8'), '# Mine\n\n{{view runs}}\n');
  fs.writeFileSync(path.join(root, 'portal.md'), 'edited');
  assert.deepEqual(init(root), ['views/needs-you.html', 'views/goals.html', 'views/timeline.html']);
  assert.equal(fs.readFileSync(path.join(root, 'portal.md'), 'utf8'), 'edited');
  assert.ok(viewTemplates().includes('kanban'));
});

test('writeView: keeps one .prev backup, lists views without backups, refuses bad names', () => {
  const root = tmp();
  assert.deepEqual(writeView(root, 'waits-on-me', '<p>one</p>'), { file: 'views/waits-on-me.html' });
  assert.deepEqual(writeView(root, 'waits-on-me.html', '<p>one</p>'), { file: 'views/waits-on-me.html' });
  assert.deepEqual(writeView(root, 'waits-on-me', '<p>two</p>'), { file: 'views/waits-on-me.html', prev: 'views/.waits-on-me.prev.html' });
  writeView(root, 'waits-on-me', '<p>three</p>');
  assert.equal(fs.readFileSync(path.join(root, 'views/.waits-on-me.prev.html'), 'utf8'), '<p>two</p>');
  assert.deepEqual(listViews(root), ['waits-on-me']);
  assert.throws(() => writeView(root, '../x', ''), /bad view name/);
});

test('create: ids never collide when a claim is already held', () => {
  const root = tmp();
  create(root, 'One');
  fs.writeFileSync(path.join(root, 'tasks', '.id-2'), '');   // another writer is creating #2 right now
  assert.equal(create(root, 'Two').id, 3);
  assert.deepEqual(load(root).map(t => t.id), [1, 3]);
  assert.ok(!fs.existsSync(path.join(root, 'tasks', '.id-3')));
});

test('viewDocument: a host can add its own CSS after the theme, and cannot close the style tag', () => {
  const root = tmp();
  const doc = viewDocument('<p>x</p>', snapshot(root), { css: ':root{--accent:red}</style><script>bad()</script>' });
  assert.match(doc, /:root\{--accent:red\}<\\\/style>/);
  assert.equal((doc.match(/<\/style>/g) || []).length, 1);
});
