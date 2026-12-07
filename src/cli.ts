#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseQuery, query, val } from './query.js';
import { check, load } from './task.js';
import { create, set } from './write.js';

const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
const args = process.argv.slice(2);
const flags: Record<string, string> = {};
const rest: string[] = [];
for (let i = 0; i < args.length; i++) { const m = /^--([\w-]+)(?:=(.*))?$/.exec(args[i]); if (m) flags[m[1]] = m[2] ?? (args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : 'true'); else rest.push(args[i]); }
const ROOT = path.resolve(flags.root || process.env.WORKBOARD_ROOT || '.');
const WHO = flags.who || process.env.WORKBOARD_WHO || 'agent';
const [cmd, ...a] = flags.help || flags.h ? ['help'] : rest;
const kv = (xs: string[]) => Object.fromEntries(xs.filter(x => x.includes('=')).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; })) as Record<string, string>;
const copy = (from: string, to: string, force = false) => { if (force || !fs.existsSync(to)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); return true; } return false; };
const templates = () => fs.readdirSync(path.join(TEMPLATES, 'views')).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5));

const HELP = `markdown-workboard — tasks are Markdown files; views are computed from them.

  workboard init [dir] [--views kanban,needs-you,…]   start a workboard (tasks/, views/, portal.md, AGENTS.md, VIEWS.md)
  workboard new "<title>" [key=value…]                 create tasks/NN-slug.md with the next id
  workboard set <id> key=value… [key=-]                change frontmatter fields (- removes); logs the change
  workboard list [filter…] [sort:field] [group:field]  print tasks, e.g. list state!=done sort:priority
  workboard check                                      report duplicate ids, unknown states, dangling after:
  workboard view list | view add <template> [name]     templates: ${templates().join(', ')}
  workboard serve [--port 4400] [--host 127.0.0.1]     the reference viewer

  --root <dir> (or WORKBOARD_ROOT) picks the workboard; --who <name> (or WORKBOARD_WHO) signs the log.`;

function main(): number {
  switch (cmd) {
    case 'init': {
      const dir = path.resolve(a[0] || '.');
      fs.mkdirSync(path.join(dir, 'tasks'), { recursive: true });
      const wanted = (flags.views ? flags.views.split(',') : ['kanban', 'needs-you', 'goals', 'timeline']).map(s => s.trim()).filter(Boolean);
      const made: string[] = [];
      for (const v of wanted) if (templates().includes(v)) { if (copy(path.join(TEMPLATES, 'views', `${v}.html`), path.join(dir, 'views', `${v}.html`))) made.push(`views/${v}.html`); }
      for (const f of ['AGENTS.md', 'VIEWS.md', 'portal.md']) if (copy(path.join(TEMPLATES, f), path.join(dir, f))) made.push(f);
      if (!fs.existsSync(path.join(dir, 'log.md'))) { fs.writeFileSync(path.join(dir, 'log.md'), '# Log\n\nNewest first. One line per change, written by whoever made it.\n\n'); made.push('log.md'); }
      console.log(`workboard ready in ${dir}\n  ${made.join('\n  ') || '(everything was already there)'}\n\nNext: workboard new "First task" by=You  ·  workboard serve`);
      return 0;
    }
    case 'new': {
      if (!a[0]) { console.error('new needs a title'); return 2; }
      const r = create(ROOT, a[0], kv(a.slice(1)), '', WHO);
      console.log(`#${r.id} ${r.file}`); return 0;
    }
    case 'set': {
      const id = Number(a[0]); const t = load(ROOT).find(x => x.id === id);
      if (!t) { console.error(`no task #${a[0]}`); return 2; }
      const fields = Object.fromEntries(Object.entries(kv(a.slice(1))).map(([k, v]) => [k, v === '-' ? null : v]));
      const ch = set(ROOT, t.file, fields, WHO);
      console.log(Object.keys(ch).length ? Object.entries(ch).map(([k, [x, y]]) => `#${id} ${k}: ${x ?? '∅'} → ${y ?? '∅'}`).join('\n') : 'nothing changed'); return 0;
    }
    case 'list': case undefined: {
      const q = parseQuery(a.join(' ')); if (!q.sort) q.sort = 'state';
      for (const g of query(load(ROOT), q)) {
        if (g.key) console.log(`\n${g.label} (${g.tasks.length})`);
        for (const t of g.tasks) console.log(`  #${String(t.id).padStart(3)}  ${t.state.padEnd(8)} ${t.priority === 'high' ? '!' : ' '} ${t.title}${t.by ? `  · ${t.by}` : ''}${t.due ? `  · ${t.due}` : ''}${t.steps.all ? `  · ${t.steps.done}/${t.steps.all}` : ''}${t.waiting_on.length ? `  · waits on ${t.waiting_on.map(i => '#' + i).join(' ')}` : ''}${t.needs_you && t.state !== 'done' ? '  · needs you' : ''}`);
      }
      return 0;
    }
    case 'check': {
      const problems = check(load(ROOT));
      console.log(problems.length ? problems.join('\n') : 'ok'); return problems.length ? 1 : 0;
    }
    case 'view': {
      if (a[0] === 'list') { console.log(templates().join('\n')); return 0; }
      if (a[0] === 'add') { const t = a[1], name = a[2] || t; if (!templates().includes(t)) { console.error(`no template "${t}" (${templates().join(', ')})`); return 2; } const to = path.join(ROOT, 'views', `${name}.html`); if (!copy(path.join(TEMPLATES, 'views', `${t}.html`), to, flags.force === 'true')) { console.error(`${to} exists (use --force)`); return 1; } console.log(`views/${name}.html`); return 0; }
      console.error(HELP); return 2;
    }
    case 'serve': { import('./serve/server.js').then(m => m.startServer({ root: ROOT, port: Number(flags.port || a[0] || 4400), host: flags.host })); return -1; }
    case 'help': case '--help': case '-h': console.log(HELP); return 0;
    default: console.error(`unknown command "${cmd}"\n\n${HELP}`); return 2;
  }
}
void val;
const code = main(); if (code >= 0) process.exit(code);
