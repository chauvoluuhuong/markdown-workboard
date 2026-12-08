import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkViews, create, init, listViews, load, snapshot, viewDocument, viewFile, viewTemplates, writeView } from '../dist/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-host-'));

test('init: makes the layout once, never overwrites, takes the views and portal asked for', () => {
  const root = tmp();
  const made = init(root, { views: ['kanban', 'runs', 'nope'], portal: '# Mine\n\n{{view runs}}\n' });
  assert.deepEqual(made.sort(), ['AGENTS.md', 'VIEWS.md', 'log.md', 'portal.md', 'views/kanban/README.md', 'views/kanban/index.html', 'views/runs/README.md', 'views/runs/index.html']);
  assert.ok(fs.existsSync(path.join(root, 'tasks')));
  assert.equal(fs.readFileSync(path.join(root, 'portal.md'), 'utf8'), '# Mine\n\n{{view runs}}\n');
  fs.writeFileSync(path.join(root, 'portal.md'), 'edited');
  assert.deepEqual(init(root), ['views/needs-you/index.html', 'views/needs-you/README.md', 'views/goals/index.html', 'views/goals/README.md', 'views/timeline/index.html', 'views/timeline/README.md']);
  assert.deepEqual(checkViews(root), [], 'the shipped templates pass check');
  assert.equal(fs.readFileSync(path.join(root, 'portal.md'), 'utf8'), 'edited');
  assert.ok(viewTemplates().includes('kanban'));
});

test('writeView: a folder with index.html and README.md; one .prev backup inside it; bad names refused', () => {
  const root = tmp();
  assert.deepEqual(writeView(root, 'waits-on-me', '<p>one</p>', { name: 'Waits on me', description: 'What waits on me, soonest first.' }),
    { file: 'views/waits-on-me/index.html', readme: 'views/waits-on-me/README.md' });
  assert.equal(fs.readFileSync(path.join(root, 'views/waits-on-me/README.md'), 'utf8'), '---\nname: Waits on me\ndescription: What waits on me, soonest first.\n---\n');
  assert.deepEqual(writeView(root, 'waits-on-me', '<p>one</p>'), { file: 'views/waits-on-me/index.html' }, 'same text: nothing written');
  assert.deepEqual(writeView(root, 'waits-on-me/index.html', '<p>two</p>'), { file: 'views/waits-on-me/index.html', prev: 'views/waits-on-me/.prev.html' });
  writeView(root, 'waits-on-me', '<p>three</p>');
  assert.equal(fs.readFileSync(path.join(root, 'views/waits-on-me/.prev.html'), 'utf8'), '<p>two</p>');
  // the README keeps its body and the fields not given
  fs.appendFileSync(path.join(root, 'views/waits-on-me/README.md'), '\nMore about it.\n');
  writeView(root, 'waits-on-me', '<p>three</p>', { description: 'Everything I owe.' });
  assert.equal(fs.readFileSync(path.join(root, 'views/waits-on-me/README.md'), 'utf8'), '---\nname: Waits on me\ndescription: Everything I owe.\n---\n\nMore about it.\n');
  assert.deepEqual(listViews(root), [{ slug: 'waits-on-me', name: 'Waits on me', description: 'Everything I owe.', file: 'views/waits-on-me/index.html' }]);
  // a new view without a name is named after its slug
  writeView(root, 'by-goal', '<p>g</p>');
  assert.match(fs.readFileSync(path.join(root, 'views/by-goal/README.md'), 'utf8'), /^---\nname: By goal\ndescription:\n---\n$/);
  assert.throws(() => writeView(root, '../x', ''), /bad view name/);
  assert.throws(() => writeView(root, 'a/b', ''), /bad view name/);
});

test('writeView: a flat views/<slug>.html moves into its folder, the old text kept as .prev.html', () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'views'));
  fs.writeFileSync(path.join(root, 'views/kanban.html'), '<p>flat</p>');
  assert.equal(viewFile(root, 'kanban'), 'views/kanban.html');
  assert.deepEqual(writeView(root, 'kanban', '<p>folder</p>', { name: 'Board', description: 'Every task by state.' }),
    { file: 'views/kanban/index.html', prev: 'views/kanban/.prev.html', readme: 'views/kanban/README.md' });
  assert.ok(!fs.existsSync(path.join(root, 'views/kanban.html')));
  assert.equal(fs.readFileSync(path.join(root, 'views/kanban/.prev.html'), 'utf8'), '<p>flat</p>');
  assert.equal(viewFile(root, 'kanban'), 'views/kanban/index.html');
});

test('listViews: folders with their README, flat files still work, the folder wins, backups and broken folders left out', () => {
  const root = tmp(), v = path.join(root, 'views');
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(v, rel)), { recursive: true }); fs.writeFileSync(path.join(v, rel), text); };
  put('needs-you/index.html', '<p>n</p>'); put('needs-you/README.md', '---\nname: Needs you\ndescription: What waits on a human.\n---\n'); put('needs-you/.prev.html', 'old');
  put('flat.html', '<p>f</p>');
  put('both.html', 'flat'); put('both/index.html', 'folder'); put('both/README.md', '---\nname: Both\ndescription: Two forms.\n---\n');
  put('noreadme/index.html', '<p>x</p>');
  put('empty/README.md', '---\nname: Empty\n---\n');
  put('.flat.prev.html', 'old');
  assert.deepEqual(listViews(root), [
    { slug: 'both', name: 'Both', description: 'Two forms.', file: 'views/both/index.html' },
    { slug: 'flat', name: 'flat', description: '', file: 'views/flat.html' },
    { slug: 'needs-you', name: 'Needs you', description: 'What waits on a human.', file: 'views/needs-you/index.html' },
    { slug: 'noreadme', name: 'noreadme', description: '', file: 'views/noreadme/index.html' },
  ]);
  assert.equal(viewFile(root, 'both'), 'views/both/index.html');
  assert.equal(viewFile(root, 'empty'), undefined);
  assert.equal(viewFile(root, '../x'), undefined);
  assert.deepEqual(checkViews(root).sort(), [
    'views/both.html: also a folder views/both/; the folder is used',
    'views/empty/: no index.html (the view)',
    'views/empty/README.md: missing description: (the question it answers)',
    'views/noreadme/: no README.md (name: and description:)',
  ]);
  put('needs-you/README.md', '---\nname: What needs me now\n---\n');
  assert.deepEqual(checkViews(root).filter(p => p.startsWith('views/needs-you')), [
    'views/needs-you/README.md: name "What needs me now" is longer than 3 words',
    'views/needs-you/README.md: missing description: (the question it answers)',
  ]);
  assert.deepEqual(listViews(path.join(root, 'nothing-here')), []);
});

test('the examples: every view is a folder that passes checkViews', () => {
  const repo = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  for (const ex of ['home-kitchen', 'morning-digest']) {
    const root = path.join(repo, 'examples', ex);
    assert.deepEqual(checkViews(root), [], ex);
    assert.ok(listViews(root).every(v => v.file.endsWith('/index.html') && v.description), ex);
  }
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
