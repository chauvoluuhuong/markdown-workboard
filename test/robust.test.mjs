// Rendering never fails a whole file: one placeholder, one task file or one view fails alone.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { check, fill, load, runtimeScript, safely } from '../dist/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-robust-'));

test('fill: a placeholder that throws stays as written with a ⚠ mark and a reason; the others still fill', () => {
  const root = tmp(); fs.mkdirSync(path.join(root, 'tasks'));
  fs.writeFileSync(path.join(root, 'tasks', '01-a.md'), '---\nid: 1\ntitle: A\nstate: doing\n---\n');
  const tasks = load(root);
  const bad = { ...tasks[0], id: 2, get labels() { throw new Error('broken labels'); } };
  const problems = [];
  const out = fill('{{count goal=x}} · {{task 1}} · {{task 2.owner}}', null, [...tasks, bad], undefined, { problems });
  assert.match(out, /⚠`\{\{count goal=x\}\}`/);
  assert.match(out, /\[#1 A\]\(#task-1\) \[\[doing\]\]/);
  assert.match(out, /⚠`\{\{task 2.owner\}\}`/);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /^\{\{count goal=x\}\}: broken labels$/);
  // without a problems list it still does not throw
  assert.doesNotThrow(() => fill("{{count goal=x}}", null, [bad]));
});

test('safely: a host resolver that throws is marked the same way', () => {
  const problems = [];
  assert.equal(safely('{{view nope}}', () => { throw new Error('no such view'); }, problems), '⚠`{{view nope}}`');
  assert.deepEqual(problems, ['{{view nope}}: no such view']);
  assert.equal(safely('{{log 3}}', () => 'ok', problems), 'ok');
});

test('load: a file without or with an unclosed frontmatter is still a task, with its problem; check reports it', () => {
  const root = tmp(); fs.mkdirSync(path.join(root, 'tasks'));
  fs.writeFileSync(path.join(root, 'tasks', '01-ok.md'), '---\nid: 1\ntitle: Fine\nstate: done\n---\nbody\n');
  fs.writeFileSync(path.join(root, 'tasks', '02-open.md'), '---\nid: 2\ntitle: Open\nstate: doing\n');
  fs.writeFileSync(path.join(root, 'tasks', '03-plain.md'), 'just notes\n');
  const tasks = load(root);
  assert.equal(tasks.length, 3);
  assert.equal(tasks[0].problem, undefined);
  assert.match(tasks[1].problem, /not closed/);
  assert.match(tasks[2].problem, /no frontmatter/);
  const c = check(tasks);
  assert.ok(c.some(l => l.startsWith('tasks/02-open.md: the frontmatter is not closed')));
  assert.ok(c.some(l => l.startsWith('tasks/03-plain.md: no frontmatter')));
});

function runtime() {
  const inserted = [], listeners = {}, messages = [];
  const body = { getBoundingClientRect: () => ({ height: 50 }), insertAdjacentHTML: (_, h) => inserted.push(h) };
  const ctx = vm.createContext({ console, document: { body }, parent: { postMessage: m => messages.push(m) }, addEventListener: (t, f) => (listeners[t] ||= []).push(f), ResizeObserver: class { observe() {} } });
  ctx.window = ctx;
  vm.runInContext(runtimeScript(), ctx);
  return { ctx, inserted, listeners, messages };
}

test('runtime: a view that throws shows its error inside its own frame and still reports its size', () => {
  const r = runtime();
  vm.runInContext('function onData(){ throw new Error("boom in view") }', r.ctx);
  r.ctx.__DATA__ = { title: '', tasks: [], log: [], goals: [] };
  assert.doesNotThrow(() => r.listeners.DOMContentLoaded[0]());
  assert.match(r.inserted.join(''), /⚠ View error: boom in view/);
  // a script error at load (window 'error' event) is shown too, once
  r.listeners.error[0]({ message: 'SyntaxError: x' }); r.listeners.error[0]({ message: 'SyntaxError: x' });
  assert.equal(r.inserted.filter(h => /SyntaxError/.test(h)).length, 1);
  assert.ok(r.messages.some(m => m.t === 'size'));
});

test('runtime: ui.card draws a task with a problem as a marked card', () => {
  const r = runtime();
  const html = r.ctx.ui.card({ file: 'tasks/03-plain.md', id: 0, title: 'plain', state: 'planning', labels: {}, by: '', due: '', priority: 'normal', after: [], waiting_on: [], ready: false, steps: { done: 0, all: 0 }, next: '', needs_you: false, body: '', problem: 'no frontmatter' });
  assert.match(html, /tcard problem/);
  assert.match(html, /no frontmatter/);
});
