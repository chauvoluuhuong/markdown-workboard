// The reference viewer: one page, no build, no client framework. Views are the user's HTML files in views/, each run in
// a sandboxed iframe with the theme, the runtime (query, ui, host) and the data inlined. The page reloads on any change.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fill } from '../fill.js';
import { parseQuery, query, val } from '../query.js';
import { load } from '../task.js';
import { STATES, type Task } from '../types.js';
import { PAGE, THEME } from './css.js';
import { bar, esc, inline, md, pill } from './md.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const runtimeJs = () => fs.readFileSync(path.join(here, '..', 'runtime.js'), 'utf8');

export interface ServeOptions { root: string; port?: number; host?: string; open?: boolean }

export function startServer(opts: ServeOptions): http.Server {
  const ROOT = path.resolve(opts.root);
  const read = (f: string) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '');
  const viewsDir = path.join(ROOT, 'views');
  const views = () => (fs.existsSync(viewsDir) ? fs.readdirSync(viewsDir).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort() : []);
  const pages = () => (fs.existsSync(path.join(ROOT, 'docs')) ? fs.readdirSync(path.join(ROOT, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`) : []);
  const data = () => {
    const tasks = load(ROOT);
    return { title: title(), tasks, log: logLines(), goals: [...new Set(tasks.map(t => t.labels.goal).filter(Boolean))] };
  };
  const logLines = () => (read('log.md').match(/^- .+$/gm) || []).map(l => l.slice(2));
  const title = () => (read('portal.md').match(/^#\s+(.+)$/m) || [])[1] || path.basename(ROOT);
  const who = (t: Task) => (t.by ? `<span class="pix ${/claude/i.test(t.by) ? 'claude' : /codex|gpt/i.test(t.by) ? 'codex' : 'you'}">${esc(t.by[0])}</span>` : '');

  /** A view frame: theme + runtime + data + the user's file, in a sandbox that can run scripts and nothing else. */
  const frame = (name: string, d: ReturnType<typeof data>, origin: string) => {
    const file = path.join(viewsDir, `${name}.html`);
    if (!fs.existsSync(file)) return `<p class="muted">No view "${esc(name)}" (views/${esc(name)}.html).</p>`;
    const json = JSON.stringify(d).replace(/<\//g, '<\\/');
    const doc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' ${origin}; style-src 'unsafe-inline' ${origin}; img-src data: ${origin}; font-src ${origin}">`
      + `<link rel="stylesheet" href="${origin}/workboard/theme.css"><script src="${origin}/workboard/runtime.js"></script><script>window.__DATA__=${json}</script>\n`
      + fs.readFileSync(file, 'utf8');
    return `<iframe class="frame" data-view="${esc(name)}" sandbox="allow-scripts" srcdoc="${esc(doc)}"></iframe>`;
  };

  function page(origin: string): string {
    const d = data(); const { tasks } = d;
    const needs = tasks.filter(t => t.needs_you && t.state !== 'done'), done = tasks.filter(t => t.state === 'done').length, working = tasks.filter(t => t.state === 'doing').length;
    const tile = (href: string, t: string, n: string | number, sub: string, cls: string) => `<a class="tile" href="${href}"><span class="tile-t">${t}<span class="muted">▸</span></span><span class="tile-b"><span class="tile-n ${cls}">${n}</span><span class="tile-s">${sub}</span></span></a>`;
    // embeds: swap each {{view}} / {{latest}} / {{log}} for a token, render the Markdown around them, then put the HTML back
    const embeds: string[] = [];
    const hold = (html: string) => `\u0000${embeds.push(html) - 1}\u0000`;
    const front = (read('portal.md') || `# ${esc(title())}\n\n{{view kanban}}\n`)
      .replace(/\{\{\s*view\s+([\w-]+)\s*\}\}/g, (_, n) => hold(frame(n, d, origin)))
      .replace(/\{\{\s*latest\s*([^}]*)\}\}/g, (_, f: string) => { const q = parseQuery(f); q.sort = q.sort || '-date'; const t = query(tasks, q).flatMap(g => g.tasks)[0]; return t ? hold(`<div class="panel latest"><div class="lhead"><a href="#task-${t.id}"><b>${esc(t.title)}</b></a><span class="muted">${esc(val(t, 'date') || t.due)} · ${esc(t.by)} · ${pill(t.state)}</span></div><div class="doc inner">${md(fill(t.body, t, tasks))}</div></div>`) : ''; })
      .replace(/\{\{\s*log\s*(\d*)\s*\}\}/g, (_, n) => hold(`<div class="panel"><ul class="log">${d.log.slice(0, +n || 5).map(l => `<li>${inline(l)}</li>`).join('') || '<li class="muted">nothing yet</li>'}</ul></div>`));
    const frontHtml = md(fill(front, null, tasks)).replace(/<p>\u0000(\d+)\u0000<\/p>|\u0000(\d+)\u0000/g, (_, a, b) => embeds[+(a ?? b)]);
    const goals = d.goals;
    const sections: [string, string][] = [
      ['home', `<div class="hdr"><div><h1 class="t">${esc(title())}</h1><div class="muted sub">${working} working · ${tasks.length} tasks · ${done} done</div></div><span class="sp"></span><span class="meta">${esc(ROOT)}</span></div>
        <div class="tiles">${tile(views().includes('needs-you') ? '#view-needs-you' : '#home', 'Needs you', needs.length, needs.length ? esc(needs[0].title) : '<span class="muted">nothing waits for you</span>', needs.length ? 'warn' : 'ok')}${tile(views().includes('goals') ? '#view-goals' : '#home', 'Goals', `${goals.filter(g => tasks.filter(t => t.labels.goal === g).every(t => t.state === 'done')).length}/${goals.length}`, goals.map(esc).join(' · ') || '<span class="muted">no goal label yet</span>', '')}${tile('#page-log.md', 'Log', d.log.length, esc(d.log[0] || ''), '')}</div>
        <div class="doc">${frontHtml}</div>`],
      ...views().map(v => [`view-${v}`, `<h1 class="t">${esc(v)}</h1><p class="meta">views/${esc(v)}.html</p>${frame(v, d, origin)}`] as [string, string]),
      ...tasks.map(t => [`task-${t.id}`, `<p class="meta">${esc(t.file)}</p><h1 class="t">#${t.id} ${esc(t.title)}</h1><div class="task-head">${pill(t.state)}${t.by ? `${who(t)} ${esc(t.by)}` : ''}${t.labels.goal ? `· ${esc(t.labels.goal)}` : ''}${t.labels.milestone ? `· ${esc(t.labels.milestone)}` : ''}${t.due ? `· due ${esc(t.due)}` : ''}${t.waiting_on.length ? `· waits on ${t.waiting_on.map(i => `<a href="#task-${i}">#${i}</a>`).join(' ')}` : ''}· ${bar(t.steps.done, t.steps.all)}</div><div class="doc">${md(fill(t.body, t, tasks))}</div><p class="meta" style="margin-top:18px">Frontmatter: ${Object.entries(t.labels).map(([k, v]) => `<code>${esc(k)}: ${esc(v)}</code>`).join(' ')}</p>`] as [string, string]),
      ...['log.md', ...pages(), 'AGENTS.md', 'VIEWS.md'].filter(f => fs.existsSync(path.join(ROOT, f))).map(f => [`page-${f}`, `<p class="meta">${esc(f)}</p><div class="doc">${md(read(f))}</div>`] as [string, string]),
    ];
    const nav = `<a class="pn" href="#home"><b>Portal</b></a><div class="pg">Views</div>${views().map(v => `<a class="pn" href="#view-${v}">${esc(v)}</a>`).join('') || '<span class="pn muted">none yet</span>'}
      <div class="pg">Tasks</div>${[...tasks].sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state)).map(t => `<a class="pn" href="#task-${t.id}"><i class="sd ${t.state}"></i><span>#${t.id} ${esc(t.title)}</span><small>${t.steps.done}/${t.steps.all}</small></a>`).join('')}
      <div class="pg">Pages</div>${['log.md', ...pages(), 'AGENTS.md', 'VIEWS.md'].filter(f => fs.existsSync(path.join(ROOT, f))).map(f => `<a class="pn" href="#page-${f}">${esc(f.replace(/\.md$/, '').replace(/^docs\//, ''))}</a>`).join('')}`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title())}</title><style>${THEME}${PAGE}</style></head><body><div class="wrap">
<aside><h1>${esc(title())}</h1><p class="sub">markdown workboard</p>${nav}</aside><main>${sections.map(([id, h]) => `<section class="page" id="${id}">${h}</section>`).join('')}</main></div>
<script>
const show=()=>{const id=decodeURIComponent((location.hash||'#home').slice(1));document.querySelectorAll('.page').forEach(s=>s.classList.toggle('on',s.id===id));document.querySelectorAll('.pn').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+id));window.scrollTo(0,0)};
addEventListener('hashchange',show);show();
addEventListener('message',e=>{const m=e.data||{};if(m.t==='open')location.hash='#task-'+m.id;else if(m.t==='view')location.hash='#view-'+m.name;else if(m.t==='size'){for(const f of document.querySelectorAll('iframe.frame'))if(f.contentWindow===e.source)f.style.height=Math.max(60,m.h+2)+'px'}});
new EventSource('/events').onmessage=()=>location.reload();
</script></body></html>`;
  }

  const clients = new Set<http.ServerResponse>();
  let timer: NodeJS.Timeout | undefined;
  fs.watch(ROOT, { recursive: true }, (_, f) => { if (f && /\.(md|html)$/.test(String(f)) && !/(^|\/)\./.test(String(f))) { clearTimeout(timer); timer = setTimeout(() => clients.forEach(r => r.write('data: changed\n\n')), 150); } });

  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://x');
    const origin = `http://${req.headers.host}`;
    try {
      if (u.pathname === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }), res.end(page(origin));
      if (u.pathname === '/data') return res.writeHead(200, { 'content-type': 'application/json' }), res.end(JSON.stringify(data()));
      if (u.pathname === '/workboard/runtime.js') return res.writeHead(200, { 'content-type': 'text/javascript' }), res.end(runtimeJs());
      if (u.pathname === '/workboard/theme.css') return res.writeHead(200, { 'content-type': 'text/css' }), res.end(THEME);
      if (u.pathname === '/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); res.write(':\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return; }
      res.writeHead(404); res.end('not here');
    } catch (e) { res.writeHead(500, { 'content-type': 'text/plain' }); res.end(String((e as Error).stack || e)); }
  });
  const port = opts.port ?? 4400, host = opts.host ?? '127.0.0.1';
  server.listen(port, host, () => console.log(`workboard: http://${host}:${port}  (${ROOT})`));
  return server;
}
