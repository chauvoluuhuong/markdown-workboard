import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { snapshot, startServer, viewDocument, VIEW_CSP } from '../dist/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..', 'examples', 'home-kitchen');

test('startServer answers /, /data and /workboard/runtime.js on an ephemeral port', async () => {
  const server = startServer({ root: ROOT, port: 0, quiet: true });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<title>Home Kitchen<\/title>/);
    assert.match(html, /<iframe class="frame" data-view="kanban"[^>]* sandbox="allow-scripts" srcdoc=/);
    assert.match(html, /id="task-4"/);
    // the sidebar lists views by their README name, the description as the title
    assert.match(html, /<a class="pn" href="#view-needs-you" title="What waits on a human, most urgent first\.">Needs you<\/a>/);
    assert.match(html, /<p class="meta">views\/workload\/index\.html<\/p>/);
    assert.match(html, /Doing <b>\d+<\/b>/, '{{count}} is filled in portal.md');
    const home = html.slice(html.indexOf('<section class="page" id="home">'), html.indexOf('</section>'));
    assert.match(home, /<iframe class="frame" data-view="needs-you"/);
    // task bodies inside the frames' data keep their own {{…}}; the portal text around them must not
    assert.doesNotMatch(home.replace(/srcdoc="[^"]*"/g, ''), /\{\{/, 'every portal placeholder is replaced');

    const data = await (await fetch(`${base}/data`)).json();
    assert.equal(data.title, 'Home Kitchen');
    assert.equal(data.tasks.length, 8);
    assert.ok(data.log.length > 0);
    assert.deepEqual(data.goals, ['Course launch', 'YouTube channel']);

    const rt = await fetch(`${base}/workboard/runtime.js`);
    assert.match(rt.headers.get('content-type'), /javascript/);
    assert.match(await rt.text(), /Object\.assign\(window, \{ query, val, matches, parseQuery, STATES, LABEL, ui, host \}\)/);

    assert.equal((await fetch(`${base}/nope`)).status, 404);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('viewDocument: inline CSP, theme, runtime and data; data cannot close the script', () => {
  const data = snapshot(ROOT);
  data.title = 'evil </script><script>alert(1)</script>';
  const doc = viewDocument('<div id="out"></div><script>function onData(d){}</script>', data);
  assert.ok(doc.includes(`content="${VIEW_CSP}"`));
  assert.doesNotMatch(VIEW_CSP, /https?:|'self'/, 'the frame may not fetch anything');
  assert.equal(doc.match(/<\/script>/g).length, 3, 'runtime, data and the view: no extra closing tag from the data');
  assert.ok(doc.includes('\\u003c/script>'));
  assert.ok(doc.indexOf('window.__DATA__') < doc.indexOf('<div id="out">'));
});
