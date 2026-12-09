// Runs every view file against real example data in a bare VM: the runtime, then the view's script, then onData.
// No DOM library: elements named by id="…" become globals with an innerHTML property, as they are in a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import vm from 'node:vm';
import { runtimeScript, snapshot } from '../dist/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..');
// every view is a folder views/<slug>/ with index.html and README.md
const htmlIn = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(dir, e.name, 'index.html'));
const slugOf = file => path.basename(path.dirname(file));

function runView(file, data) {
  const html = fs.readFileSync(file, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(scripts.length, `${path.basename(file)} has an inline script`);
  const elements = Object.fromEntries([...html.matchAll(/\bid="([\w-]+)"/g)].map(m => [m[1], { id: m[1], innerHTML: '' }]));
  const messages = [], listeners = {};
  // messages are copied out of the VM realm so deepEqual compares plain objects
  const post = m => messages.push(JSON.parse(JSON.stringify(m)));
  const body = { getBoundingClientRect: () => ({ height: 100 }), insertAdjacentHTML() {} };
  const ctx = vm.createContext({
    ...elements,
    console,
    document: { body, documentElement: body, getElementById: id => elements[id] || null, querySelector: () => null, querySelectorAll: () => [] },
    parent: { postMessage: post },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    ResizeObserver: class { observe() {} },
  });
  ctx.window = ctx;
  vm.runInContext(runtimeScript(), ctx, { filename: 'runtime.js' });
  for (const s of scripts) vm.runInContext(s, ctx, { filename: path.basename(file) });
  assert.equal(typeof ctx.onData, 'function', `${slugOf(file)} defines onData`);
  ctx.onData(JSON.parse(JSON.stringify(data)));
  return { elements, messages, listeners, ctx };
}

const kitchen = snapshot(path.join(repo, 'examples', 'home-kitchen'));
const digest = snapshot(path.join(repo, 'examples', 'morning-digest'));
const hourly = snapshot(path.join(repo, 'examples', 'hourly-news'));

for (const file of htmlIn(path.join(repo, 'templates', 'views'))) {
  for (const [name, data] of [['home-kitchen', kitchen], ['morning-digest', digest], ['hourly-news', hourly]]) {
    test(`template ${slugOf(file)} renders ${name} data`, () => {
      const { elements } = runView(file, data);
      const out = Object.values(elements).map(e => e.innerHTML).join('');
      assert.ok(out.length > 0, 'writes something');
      assert.doesNotMatch(out, /undefined|NaN|\[object Object\]/);
      // every task it shows can be opened
      for (const m of out.matchAll(/data-open="([^"]*)"/g)) assert.match(m[1], /^\d+$/);
    });
  }
}

for (const [ex, data] of [['home-kitchen', kitchen], ['morning-digest', digest], ['hourly-news', hourly]]) {
  for (const file of htmlIn(path.join(repo, 'examples', ex, 'views'))) {
    test(`example view ${ex}/${slugOf(file)} renders`, () => {
      const out = Object.values(runView(file, data).elements).map(e => e.innerHTML).join('');
      assert.ok(out.length > 0);
      assert.doesNotMatch(out, /undefined|NaN|\[object Object\]/);
    });
  }
}

test('kanban: one column per state, every task once, cards open their task', () => {
  const { elements } = runView(path.join(repo, 'templates', 'views', 'kanban', 'index.html'), kitchen);
  const html = elements.board.innerHTML;
  assert.deepEqual([...html.matchAll(/class="colh">([^<]+)/g)].map(m => m[1]), ['Planning', 'Ready', 'Doing', 'To check', 'Done', 'Waiting', 'Blocked']);
  const opened = [...html.matchAll(/data-open="(\d+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b);
  assert.deepEqual(opened, kitchen.tasks.map(t => t.id).sort((a, b) => a - b));
});

test('runtime: a data-open click posts {t:"open"} to the host, and size is posted after onData', () => {
  const { messages, listeners } = runView(path.join(repo, 'templates', 'views', 'needs-you', 'index.html'), kitchen);
  const el = { closest: () => ({ dataset: { open: '4' } }) };
  let prevented = false;
  listeners.click[0]({ target: el, preventDefault: () => { prevented = true; } });
  assert.ok(prevented);
  assert.deepEqual(messages.at(-1), { t: 'open', id: 4 });
  // DOMContentLoaded runs onData with window.__DATA__ and reports the height
  messages.length = 0;
  listeners.message[0]({ data: { t: 'size?' } });
  assert.deepEqual(messages, [{ t: 'size', h: 100 }]);
});

test('runtime: ui helpers escape text', () => {
  const { ctx } = runView(path.join(repo, 'templates', 'views', 'kanban', 'index.html'), kitchen);
  const t = { ...kitchen.tasks[0], title: '<img src=x onerror=alert(1)>', by: '"><b>' };
  const card = ctx.ui.card(t);
  assert.doesNotMatch(card, /<img|"><b>/);
  assert.match(card, /&lt;img/);
  assert.equal(ctx.ui.esc('<&">'), '&lt;&amp;&quot;&gt;');
});

test('runs: a thin strip of 14 days; a run that is doing is a bar in progress, never an empty frame', () => {
  const file = path.join(repo, 'templates', 'views', 'runs', 'index.html');
  const today = new Date();
  const ymd = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const ago = n => { const x = new Date(today); x.setDate(x.getDate() - n); return ymd(x); };
  const task = (id, state, date) => ({ id, file: `tasks/${id}.md`, title: `Run ${id}`, state, by: 'Linh', due: '', priority: '', after: [], waiting_on: [], needs_you: false, labels: { kind: 'run', date: `${date} 09:00` }, steps: { all: 0, done: 0 }, next: '', body: '' });
  const only = { title: 'Linh', log: [], goals: [], tasks: [task(1, 'doing', ago(0))] };
  const a = runView(file, only).elements.strip.innerHTML;
  assert.equal((a.match(/<a /g) || []).length, 14, 'a bar a day');
  assert.match(a, /class="doing" data-open="1"/);
  const mixed = { title: 'Linh', log: [], goals: [], tasks: [task(1, 'done', ago(3)), task(2, 'failed', ago(1)), task(3, 'doing', ago(2))], schedule: { on: 1, total: 1, next: '2030-01-01T08:30', next_text: 'tomorrow 08:30', text: '' } };
  const b = runView(file, mixed).elements.strip.innerHTML;
  assert.match(b, /class="done" data-open="1"/);
  assert.match(b, /class="failed" data-open="2"/);
  assert.match(b, /class="doing" data-open="3"/, 'a run still doing is today');
  assert.match(b, /today · next tomorrow 08:30/);
  assert.equal(runView(file, { title: 'x', log: [], goals: [], tasks: [] }).elements.strip.innerHTML, '<p class="empty">No run yet.</p>');
});
