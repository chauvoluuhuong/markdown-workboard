// The reference viewer: one page, no build, no client framework. Views are the user's HTML files in views/, each run in
// a sandboxed iframe with the theme, the runtime (query, ui, host) and the data inlined. A task change is pushed to the open views as data; any other change reloads the page.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fill, safely } from '../fill.js';
import { parseQuery, query, val } from '../query.js';
import { STATES, type Task } from '../types.js';
import { runtimeScript, snapshot, viewDocument } from '../view.js';
import { listViews, viewFile } from '../write.js';
import { watch } from '../watch.js';
import { PAGE, THEME } from './css.js';
import { bar, esc, inline, md, pill } from './md.js';

/** `port: 0` picks a free port; `quiet` skips the startup line. */
export interface ServeOptions { root: string; port?: number; host?: string; quiet?: boolean }

export function startServer(opts: ServeOptions): http.Server {
  const ROOT = path.resolve(opts.root);
  const read = (f: string) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '');
  // views/<slug>/ (index.html + README.md with name: and description:) or a flat views/<slug>.html; backups are dot files
  const views = () => listViews(ROOT);
  const has = (slug: string) => views().some(v => v.slug === slug);
  const pages = () => (fs.existsSync(path.join(ROOT, 'docs')) ? fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`) : []);
  const data = () => snapshot(ROOT);
  // shown in the header: the board's path from where the viewer was started, not the absolute path
  const where = path.relative(process.cwd(), ROOT) || '.';
  const title = () => (read('portal.md').match(/^#\s+(.+)$/m) || [])[1] || path.basename(ROOT);
  const who = (t: Task) => (t.by ? `<span class="pix ${/claude/i.test(t.by) ? 'claude' : /codex|gpt/i.test(t.by) ? 'codex' : 'you'}">${esc(t.by[0])}</span>` : '');

  /** A view frame: theme + runtime + data + the user's file, in a sandbox that can run scripts and nothing else. */
  const frame = (name: string, d: ReturnType<typeof data>) => {
    const file = viewFile(ROOT, name);
    if (!file) return `<p class="muted">No view "${esc(name)}" (views/${esc(name)}/index.html).</p>`;
    return `<iframe class="frame" data-view="${esc(name)}" title="${esc(name)}" sandbox="allow-scripts" srcdoc="${esc(viewDocument(fs.readFileSync(path.join(ROOT, file), 'utf8'), d))}"></iframe>`;
  };

  function page(): string {
    const d = data(); const { tasks } = d;
    const needs = tasks.filter(t => t.needs_you && t.state !== 'done'), done = tasks.filter(t => t.state === 'done').length, working = tasks.filter(t => t.state === 'doing').length;
    const tile = (href: string, t: string, n: string | number, sub: string, cls: string) => `<a class="tile" href="${href}"><span class="tile-t">${t}<span class="muted">▸</span></span><span class="tile-b"><span class="tile-n ${cls}">${n}</span><span class="tile-s">${sub}</span></span></a>`;
    // embeds: swap each {{view}} / {{latest}} / {{log}} for a token, render the Markdown around them, then put the HTML back
    const embeds: string[] = [];
    const hold = (html: string) => `\u0000${embeds.push(html) - 1}\u0000`;
    // the first heading of portal.md is the page title, shown in the header already
    const problems: string[] = [];
    const front = (read('portal.md') || '{{view kanban}}\n').replace(/^#\s+.+\n?/m, '')
      .replace(/\{\{\s*view\s+([\w-]+)\s*\}\}/g, (m, n) => safely(m, () => hold(frame(n, d)), problems))
      .replace(/\{\{\s*latest\s*([^}]*)\}\}/g, (m, f: string) => safely(m, () => { const q = parseQuery(f); q.sort = q.sort || '-date'; const t = query(tasks, q).flatMap(g => g.tasks)[0]; return t ? hold(`<div class="panel latest"><div class="lhead"><a href="#task-${t.id}"><b>${esc(t.title)}</b></a><span class="muted">${esc(val(t, 'date') || t.due)} · ${esc(t.by)} · ${pill(t.state)}</span></div><div class="doc inner">${md(fill(t.body, t, tasks, undefined, { problems }))}</div></div>`) : ''; }, problems))
      .replace(/\{\{\s*log\s*(\d*)\s*\}\}/g, (m, n) => safely(m, () => hold(`<div class="panel"><ul class="log">${d.log.slice(0, +n || 5).map(l => `<li>${inline(l)}</li>`).join('') || '<li class="muted">nothing yet</li>'}</ul></div>`), problems));
    const frontHtml = md(fill(front, null, tasks, undefined, { problems })).replace(/<p>\u0000(\d+)\u0000<\/p>|\u0000(\d+)\u0000/g, (_, a, b) => embeds[+(a ?? b)])
      + (problems.length ? `<div class="panel"><p class="empty" style="color:var(--bad)">⚠ ${problems.map(esc).join('<br>⚠ ')}</p></div>` : '');
    const goals = d.goals;
    const sections: [string, string][] = [
      ['home', `<div class="hdr"><div><h1 class="t">${esc(title())}</h1><div class="muted sub">${working} working · ${tasks.length} tasks · ${done} done</div></div><span class="sp"></span><span class="meta">${esc(where)}</span></div>
        <div class="tiles">${tile(has('needs-you') ? '#view-needs-you' : '#home', 'Needs you', needs.length, needs.length ? esc(needs[0].title) : '<span class="muted">nothing waits for you</span>', needs.length ? 'warn' : 'ok')}${tile(has('goals') ? '#view-goals' : '#home', 'Goals', `${goals.filter(g => tasks.filter(t => t.labels.goal === g).every(t => t.state === 'done')).length}/${goals.length}`, goals.map(esc).join(' · ') || '<span class="muted">no goal label yet</span>', '')}${tile('#page-log.md', 'Log', d.log.length, esc(d.log[0] || ''), '')}</div>
        <div class="doc">${frontHtml}</div>`],
      ...views().map(v => [`view-${v.slug}`, `<h1 class="t">${esc(v.name)}</h1><p class="muted sub">${esc(v.description)}</p><p class="meta">${esc(v.file)}</p>${frame(v.slug, d)}`] as [string, string]),
      ...tasks.map(t => {
        const facts = [pill(t.state), t.by && `${who(t)}${esc(t.by)}`, t.labels.goal && esc(t.labels.goal), t.labels.milestone && esc(t.labels.milestone), t.due && `due ${esc(t.due)}`,
          t.waiting_on.length && `waits on ${t.waiting_on.map(i => `<a href="#task-${i}">#${i}</a>`).join(' ')}`, t.steps.all && bar(t.steps.done, t.steps.all)].filter(Boolean);
        return [`task-${t.id}`, `<p class="meta">${esc(t.file)}</p><h1 class="t">#${t.id} ${esc(t.title)}</h1><div class="task-head">${facts.map(f => `<span>${f}</span>`).join('')}</div><div class="doc">${md(fill(t.body, t, tasks))}</div><div class="fm meta">${Object.entries(t.labels).map(([k, v]) => `<code>${esc(k)}: ${esc(v)}</code>`).join('')}</div>`] as [string, string];
      }),
      // docs/ pages get {{…}} filled; AGENTS.md and VIEWS.md show the placeholders as written
      ...['log.md', ...pages(), 'AGENTS.md', 'VIEWS.md'].filter(f => fs.existsSync(path.join(ROOT, f))).map(f => [`page-${f}`, `<p class="meta">${esc(f)}</p><div class="doc">${md(f.startsWith('docs/') ? fill(read(f), null, tasks) : read(f))}</div>`] as [string, string]),
    ];
    const nav = `<a class="pn" href="#home"><b>Portal</b></a><div class="pg">Views</div>${views().map(v => `<a class="pn" href="#view-${esc(v.slug)}" title="${esc(v.description)}">${esc(v.name)}</a>`).join('') || '<span class="pn muted">none yet</span>'}
      <div class="pg">Tasks</div>${[...tasks].sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state)).map(t => `<a class="pn" href="#task-${t.id}"><i class="sd ${t.state}"></i><span>#${t.id} ${esc(t.title)}</span><small>${t.steps.done}/${t.steps.all}</small></a>`).join('')}
      <div class="pg">Pages</div>${['log.md', ...pages(), 'AGENTS.md', 'VIEWS.md'].filter(f => fs.existsSync(path.join(ROOT, f))).map(f => `<a class="pn" href="#page-${f}">${esc(f.replace(/\.md$/, '').replace(/^docs\//, ''))}</a>`).join('')}`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title())}</title><style>${THEME}${PAGE}</style>
<script>
// Registered before any frame exists, so no message from a view is missed.
addEventListener('message',e=>{const m=e.data||{};if(m.t==='open')location.hash='#task-'+m.id;else if(m.t==='view')location.hash='#view-'+m.name;else if(m.t==='size'){for(const f of document.querySelectorAll('iframe.frame'))if(f.contentWindow===e.source&&m.h>0)f.style.height=m.h+'px'}});
// A frame measured while its page was hidden reports 0: ask again once it loads and whenever its page is shown.
const askSize=()=>setTimeout(()=>document.querySelectorAll('.page.on iframe.frame').forEach(f=>f.contentWindow&&f.contentWindow.postMessage({t:'size?'},'*')),30);
document.addEventListener('load',e=>{if(e.target.matches&&e.target.matches('iframe.frame'))askSize()},true);
</script></head><body><div class="wrap">
<aside><h1>${esc(title())}</h1><p class="sub">markdown workboard</p>${nav}</aside><main>${sections.map(([id, h]) => `<section class="page" id="${id}">${h}</section>`).join('')}</main></div>
<script>
const show=keep=>{const id=decodeURIComponent((location.hash||'#home').slice(1));const on=document.getElementById(id)?id:'home';document.querySelectorAll('.page').forEach(s=>s.classList.toggle('on',s.id===on));document.querySelectorAll('.pn').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+on));askSize();keep===true||window.scrollTo(0,0)};
addEventListener('hashchange',show);show();
// A task changed: every view frame gets the new data and what changed, and keeps running. The page around the frames is
// patched from a fresh copy: a part without a frame is replaced, a frame is left alone. Anything that does not line up reloads.
const patch=(a,b)=>{if(a.matches('iframe.frame'))return b.matches('iframe.frame');if(!a.querySelector('iframe.frame')){if(a.innerHTML!==b.innerHTML)a.innerHTML=b.innerHTML;return !b.querySelector('iframe.frame')}return a.children.length===b.children.length&&[...a.children].every((c,i)=>c.tagName===b.children[i].tagName&&patch(c,b.children[i]))};
const live=async m=>{
  document.querySelectorAll('iframe.frame').forEach(f=>f.contentWindow&&f.contentWindow.postMessage({t:'data',data:m.data,changes:m.changes},'*'));
  const doc=new DOMParser().parseFromString(await(await fetch('/')).text(),'text/html'),main=document.querySelector('main');
  document.querySelector('aside').innerHTML=doc.querySelector('aside').innerHTML;
  for(const s of main.querySelectorAll('section.page'))if(!doc.getElementById(s.id))s.remove();
  for(const s of doc.querySelectorAll('section.page')){const cur=document.getElementById(s.id);if(!cur)main.appendChild(document.importNode(s,true));else if(!patch(cur,s))return location.reload()}
  show(true);
};
new EventSource('/events').onmessage=e=>{const m=JSON.parse(e.data);m.data?live(m).catch(()=>location.reload()):location.reload()};
</script></body></html>`;
  }

  const clients = new Set<http.ServerResponse>();
  // a change to task files (and the log they write) goes to the open pages as data; anything else (a view, portal.md, a doc) reloads them
  const stop = watch(ROOT, (d, changes) => {
    if (changes.files.length && !changes.files.some(f => /\.(md|html)$/.test(f))) return;
    const soft = changes.files.length > 0 && changes.files.every(f => f.startsWith('tasks/') || f === 'log.md');
    const line = `data: ${JSON.stringify(soft ? { data: d, changes } : {})}\n\n`;
    clients.forEach(r => r.write(line));
  }, 150);

  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://x');
    try {
      if (u.pathname === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }), res.end(page());
      if (u.pathname === '/data') return res.writeHead(200, { 'content-type': 'application/json' }), res.end(JSON.stringify(data()));
      if (u.pathname === '/workboard/runtime.js') return res.writeHead(200, { 'content-type': 'text/javascript' }), res.end(runtimeScript());
      if (u.pathname === '/workboard/theme.css') return res.writeHead(200, { 'content-type': 'text/css' }), res.end(THEME);
      if (u.pathname === '/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); res.write(':\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return; }
      res.writeHead(404); res.end('not here');
    } catch (e) { res.writeHead(500, { 'content-type': 'text/plain' }); res.end(String((e as Error).stack || e)); }
  });
  server.on('close', () => { stop(); clients.forEach(r => r.end()); });
  const port = opts.port ?? 4400, host = opts.host ?? '127.0.0.1';
  server.listen(port, host, () => { if (!opts.quiet) console.log(`workboard: http://${host}:${(server.address() as { port: number }).port}  (${ROOT})`); });
  return server;
}
