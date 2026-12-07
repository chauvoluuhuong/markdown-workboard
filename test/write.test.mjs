import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { create, load, log, parseFrontmatter, set } from '../dist/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-'));
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
const entries = root => read(root, 'log.md').split('\n').filter(l => l.startsWith('- '));

test('create: next free id, slug file name, required fields first, default body, log line', () => {
  const root = tmp();
  const a = create(root, 'Take payments', { by: 'Codex', goal: 'Launch' }, '', 'Codex');
  assert.deepEqual(a, { file: 'tasks/01-take-payments.md', id: 1 });
  const { head, body } = parseFrontmatter(read(root, a.file));
  assert.deepEqual(Object.keys(head), ['id', 'title', 'state', 'by', 'goal']);
  assert.equal(head.state, 'planning');
  assert.match(body, /\*\*Done when:\*\*/);
  assert.match(body, /- \[ \]/);

  const b = create(root, 'Nhận thanh toán (thẻ & chuyển khoản)', { state: 'ready' }, '- [ ] step\n');
  assert.equal(b.id, 2);
  assert.equal(b.file, 'tasks/02-nhan-thanh-toan-the-chuyen-khoan.md');
  assert.equal(parseFrontmatter(read(root, b.file)).head.state, 'ready');

  // ids continue after the highest one, even with gaps
  fs.writeFileSync(path.join(root, 'tasks', '40-old.md'), '---\nid: 40\ntitle: Old\nstate: done\n---\n');
  assert.equal(create(root, 'After the gap').id, 41);

  const log = entries(root);
  assert.equal(log.length, 3);
  assert.match(log[0], /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} · agent · #41 After the gap: created \(planning\)$/);
  assert.match(log[2], / · Codex · #1 Take payments: created \(planning\)$/);
  assert.equal(load(root).length, 4);
});

test('set: changes only the frontmatter, keeps the body and key order, removes with null, logs what changed', () => {
  const root = tmp();
  const { file } = create(root, 'Film lesson 1', { by: 'Huong', due: '2026-12-12' }, 'Body stays.\n\n- [ ] Shoot\n', 'Huong');
  const changed = set(root, file, { state: 'doing', due: null, note: 'quote: "yes"' }, 'Claude');
  assert.deepEqual(changed, { state: ['planning', 'doing'], due: ['2026-12-12', null], note: [undefined, 'quote: "yes"'] });
  const { head, body } = parseFrontmatter(read(root, file));
  assert.deepEqual(head, { id: '1', title: 'Film lesson 1', state: 'doing', by: 'Huong', note: 'quote: "yes"' });
  assert.equal(body, 'Body stays.\n\n- [ ] Shoot\n');
  const top = entries(root)[0];
  assert.match(top, / · Claude · #1 Film lesson 1: state planning → doing, due 2026-12-12 → ∅, note ∅ → quote: "yes"$/);
});

test('set: nothing to change writes nothing and logs nothing', () => {
  const root = tmp();
  const { file } = create(root, 'Same', { by: 'A' });
  const before = read(root, file), logBefore = read(root, 'log.md');
  assert.deepEqual(set(root, file, { by: 'A', missing: null }), {});
  assert.equal(read(root, file), before);
  assert.equal(read(root, 'log.md'), logBefore);
});

test('log: newest first under the header; a log without entries or without a header still works', () => {
  const root = tmp();
  log(root, 'A', 'first');
  log(root, 'B', 'second\nwith a newline');
  const src = read(root, 'log.md');
  assert.match(src, /^# Log\n\nNewest first\./);
  assert.deepEqual(entries(root).map(l => l.replace(/^- [\d-]+ [\d:]+ · /, '')), ['B · second with a newline', 'A · first']);

  fs.writeFileSync(path.join(root, 'log.md'), '# My log\n\nNotes here.\n');
  log(root, 'C', 'third');
  assert.match(read(root, 'log.md'), /^# My log\n\nNotes here\.\n\n- .* · C · third\n$/);

  fs.writeFileSync(path.join(root, 'log.md'), '- old · X · y\n');
  log(root, 'D', 'fourth');
  assert.deepEqual(entries(root).map(l => l.split(' · ')[1]), ['D', 'X']);
});
