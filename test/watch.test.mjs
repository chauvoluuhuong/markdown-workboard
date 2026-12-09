// What a host hears when the board changes: watch → (data, changes), the runtime → onData(data, changes), the viewer → its open pages.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import vm from 'node:vm';
import { create, diff, init, load, runtimeScript, set, snapshot, startServer, watch } from '../dist/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-watch-')));
/** Resolves with the arguments of the next call of the function it hands out. */
const next = () => { let fn; const p = new Promise(r => { fn = (...a) => r(a); }); return [p, (...a) => fn(...a)]; };

test('diff: added, removed and changed by id; from/to only when the state moved', () => {
  const root = tmp();
  create(root, 'One', { state: 'doing' }); create(root, 'Two'); create(root, 'Three');
  const before = load(root);
  set(root, before[0].file, { state: 'done', articles: '4' }, 'x');
  set(root, before[1].file, { by: 'Scout' }, 'x');
  fs.appendFileSync(path.join(root, before[1].file), '\n- [ ] a step\n');
  create(root, 'Four');
  fs.rmSync(path.join(root, before[2].file));
  const c = diff(before, load(root));
  assert.deepEqual(c.added, [4]);
  assert.deepEqual(c.removed, [3]);
  assert.deepEqual(c.changed, [{ id: 1, fields: ['state', 'articles'], from: 'doing', to: 'done' }, { id: 2, fields: ['by', 'body'] }]);
  assert.deepEqual(diff(before, before), { added: [], removed: [], changed: [], files: [] });
});

test('watch: onChange gets the board and what changed; dot files are not changes', async () => {
  const root = tmp();
  init(root, { views: [] });
  const one = create(root, 'Scan 09:00', { kind: 'scan', state: 'doing' });
  let calls = 0, [got, tell] = next();
  const stop = watch(root, (d, c) => { calls++; tell(d, c); }, 40);
  try {
    await new Promise(r => setTimeout(r, 150));   // let the watcher settle (macOS reports the files just written)
    calls = 0; [got, tell] = next();
    set(root, one.file, { state: 'done', summary: 'Three new articles' }, 'Scout');
    let [d, c] = await got;
    assert.equal(d.tasks[0].state, 'done');
    assert.deepEqual(c.changed, [{ id: 1, fields: ['state', 'summary'], from: 'doing', to: 'done' }]);
    assert.ok(c.files.includes(one.file));

    [got, tell] = next();
    const two = create(root, 'Scan 10:00', { kind: 'scan' });
    [d, c] = await got;
    assert.deepEqual([c.added, c.removed, d.tasks.length], [[2], [], 2]);

    [got, tell] = next();
    fs.rmSync(path.join(root, two.file));
    [d, c] = await got;
    assert.deepEqual([c.added, c.removed, d.tasks.length], [[], [2], 1]);

    calls = 0;
    fs.writeFileSync(path.join(root, 'tasks', '.id-9'), '');
    await new Promise(r => setTimeout(r, 200));
    assert.equal(calls, 0, 'a dot file (an id claim, a backup) is not a change');
  } finally { stop(); }
});

test('watch: when the board folder goes away the watch stops and says nothing; stop() is still safe', async () => {
  const root = tmp();
  init(root, { views: [] });
  create(root, 'Scan 09:00', { kind: 'scan' });
  let calls = 0;
  const stop = watch(root, () => { calls++; }, 40);
  await new Promise(r => setTimeout(r, 150));
  calls = 0;
  fs.rmSync(root, { recursive: true, force: true });
  await new Promise(r => setTimeout(r, 300));
  assert.equal(calls, 0, 'a vanished board is not "every task removed"');
  assert.doesNotThrow(() => { stop(); stop(); });
});

test('runtime: onData gets changes, empty on the first call, the host\'s on a {t:"data"} message', () => {
  const seen = [], listeners = {};
  const body = { getBoundingClientRect: () => ({ height: 1 }), insertAdjacentHTML() {} };
  const ctx = vm.createContext({ console, document: { body }, parent: { postMessage() {} }, addEventListener: (t, f) => (listeners[t] ||= []).push(f), ResizeObserver: class { observe() {} } });
  ctx.window = ctx; ctx.__DATA__ = { title: 'x', tasks: [], log: [], goals: [] };
  ctx.onData = (d, c) => seen.push(JSON.parse(JSON.stringify(c)));
  vm.runInContext(runtimeScript(), ctx);
  listeners.DOMContentLoaded[0]();
  listeners.message[0]({ data: { t: 'data', data: ctx.__DATA__, changes: { added: [7], removed: [], changed: [], files: ['tasks/07.md'] } } });
  listeners.message[0]({ data: { t: 'data', data: ctx.__DATA__ } });
  const none = { added: [], removed: [], changed: [], files: [] };
  assert.deepEqual(seen, [none, { ...none, added: [7], files: ['tasks/07.md'] }, none]);
});

test('viewer: a task change reaches the open pages as data and changes; another file asks for a reload', async () => {
  const root = tmp();
  init(root, { views: ['feed'], portal: '# Hourly\n\n{{view feed}}\n' });
  const one = create(root, 'Scan 09:00', { kind: 'scan', state: 'doing' });
  const server = startServer({ root, port: 0, quiet: true });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const ac = new AbortController();
  try {
    const events = (await fetch(`${base}/events`, { signal: ac.signal })).body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    const event = async () => { for (;;) { const m = /^data: (.*)\n\n/m.exec(buf); if (m) { buf = buf.slice(m.index + m[0].length); return JSON.parse(m[1]); } const { value, done } = await events.read(); if (done) throw new Error('events closed'); buf += value; } };
    await new Promise(r => setTimeout(r, 200));
    set(root, one.file, { state: 'done' }, 'Scout');
    let m = await event();
    while (!m.changes || !m.changes.changed.length) m = await event();
    assert.deepEqual(m.changes.changed, [{ id: 1, fields: ['state'], from: 'doing', to: 'done' }]);
    assert.equal(m.data.tasks[0].state, 'done');
    fs.writeFileSync(path.join(root, 'portal.md'), '# Hourly news\n\n{{view feed}}\n');
    m = await event();
    while (m.data) m = await event();
    assert.deepEqual(m, {}, 'no data: the page reloads');
  } finally { ac.abort(); server.closeAllConnections(); server.close(); }
});

test('feed: runs newest first with their headlines; a run that lands is new until it is opened', () => {
  const html = fs.readFileSync(path.join(here, '..', 'templates', 'views', 'feed', 'index.html'), 'utf8');
  const feed = { innerHTML: '' }, listeners = {};
  const ctx = vm.createContext({ console, document: { body: { getBoundingClientRect: () => ({ height: 1 }) }, getElementById: () => feed }, parent: { postMessage() {} }, addEventListener: (t, f) => (listeners[t] ||= []).push(f), ResizeObserver: class { observe() {} } });
  ctx.window = ctx;
  vm.runInContext(runtimeScript(), ctx);
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], ctx);
  const data = () => JSON.parse(JSON.stringify(snapshot(path.join(here, '..', 'examples', 'hourly-news'))));
  const none = { added: [], removed: [], changed: [], files: [] };

  const d = data();
  ctx.onData(d, none);
  assert.deepEqual([...feed.innerHTML.matchAll(/class="need run[^"]*" href="#" data-open="(\d+)"/g)].map(m => m[1]), ['5', '4', '3', '2', '1']);
  assert.match(feed.innerHTML, /<b>2026-12-08<\/b><span>5 runs · 14 articles · 1 failed<\/span>/);
  assert.match(feed.innerHTML, /<li>Ministry announces the 2027 graduation exam dates<\/li>/);
  assert.doesNotMatch(feed.innerHTML, /<li>Hanoi announces one ticket for metro and bus<\/li>/, 'the headline the summary already says is not repeated');
  assert.equal((feed.innerHTML.match(/<a class="none"/g) || []).length, 19, 'an hour without a run is an empty cell');
  assert.match(feed.innerHTML, /class="failed" data-open="3"/);
  assert.doesNotMatch(feed.innerHTML, /chip new/);

  // 11:00 starts: a run that is still doing is shown scanning, not new
  const scan = { ...d.tasks[4], id: 6, title: 'News scan 11:00', state: 'doing', body: '', labels: { kind: 'scan', date: '2026-12-08 11:00' } };
  ctx.onData({ ...d, tasks: [...d.tasks, scan] }, { ...none, added: [6] });
  assert.match(feed.innerHTML, /scanning now/);
  assert.doesNotMatch(feed.innerHTML, /chip new/);
  // it lands: new, flashed once, and the count says so
  const done = { ...scan, state: 'done', labels: { ...scan.labels, summary: 'The 11:00 news', articles: '2' }, body: '- **One story** — two sentences.\n' };
  const after = { ...d, tasks: [...d.tasks, done] };
  ctx.onData(after, { ...none, changed: [{ id: 6, fields: ['state', 'summary', 'articles', 'body'], from: 'doing', to: 'done' }] });
  assert.match(feed.innerHTML, /class="need run fresh land" href="#" data-open="6"/);
  assert.match(feed.innerHTML, /<span class="chip new">1 new<\/span>/);
  assert.match(feed.innerHTML, /<b>The 11:00 news<\/b><span class="chip new">new<\/span><ul class="heads"><li>One story<\/li>/);
  // an unrelated change later: still new, not flashed again
  ctx.onData(after, { ...none, changed: [{ id: 1, fields: ['topics'] }] });
  assert.match(feed.innerHTML, /class="need run fresh" href="#" data-open="6"/);
  // opened: read
  for (const f of listeners.click) f({ target: { closest: () => ({ dataset: { open: '6' } }) }, preventDefault() {} });
  assert.doesNotMatch(feed.innerHTML, /chip new|fresh/);
});
