import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, parseFrontmatter, serializeFrontmatter } from './task.js';

export const LOG_HEAD = '# Log\n\nNewest first. One line per change, written by whoever made it.\n\n';
const stamp = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

/** Append one line to `log.md`. The log is a courtesy for readers, not truth: it can be lost without harm. */
export function log(root: string, who: string, text: string): void {
  const f = path.join(root, 'log.md');
  const line = `- ${stamp()} · ${who} · ${text.replace(/\s*\n\s*/g, ' ')}\n`;
  if (!fs.existsSync(f)) return fs.writeFileSync(f, LOG_HEAD + line);
  const cur = fs.readFileSync(f, 'utf8');
  // newest first: insert before the first entry, or after the header when there is none
  const i = cur.startsWith('- ') ? 0 : cur.indexOf('\n- ') + 1;
  fs.writeFileSync(f, i > 0 || cur.startsWith('- ') ? cur.slice(0, i) + line + cur.slice(i) : cur.replace(/\s*$/, '\n\n') + line);
}

/** Change frontmatter fields of one task file in place. The body is untouched. Returns what changed. */
export function set(root: string, file: string, fields: Record<string, string | null>, who = 'agent'): Record<string, [string | undefined, string | null]> {
  const abs = path.join(root, file);
  const { head, body } = parseFrontmatter(fs.readFileSync(abs, 'utf8'));
  const changed: Record<string, [string | undefined, string | null]> = {};
  for (const [k, v] of Object.entries(fields)) {
    if ((head[k] ?? null) === v) continue;
    changed[k] = [head[k], v];
    if (v === null) delete head[k]; else head[k] = v;
  }
  if (!Object.keys(changed).length) return changed;
  fs.writeFileSync(abs, serializeFrontmatter(head, body));
  const what = Object.entries(changed).map(([k, [a, b]]) => `${k} ${a ?? '∅'} → ${b ?? '∅'}`).join(', ');
  log(root, who, `#${head.id} ${head.title}: ${what}`);
  return changed;
}

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'task';

/** Create a task file with the next free id. `fields` go in the frontmatter after id, title, state. */
export function create(root: string, title: string, fields: Record<string, string> = {}, body = '', who = 'agent'): { file: string; id: number } {
  const dir = path.join(root, 'tasks');
  fs.mkdirSync(dir, { recursive: true });
  let id = load(root).reduce((m, t) => Math.max(m, t.id), 0) + 1;
  // two writers may pick the same id at once: a file per id is claimed exclusively, the loser takes the next one
  for (;;) {
    const claim = path.join(dir, `.id-${id}`);
    try { fs.writeFileSync(claim, '', { flag: 'wx' }); break; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; id++; }
  }
  const head: Record<string, string> = { id: String(id), title, state: fields.state || 'planning', ...fields };
  const file = `tasks/${String(id).padStart(2, '0')}-${slug(title)}.md`;
  try {
    fs.writeFileSync(path.join(root, file), serializeFrontmatter(head, body || `**Done when:** \n\n## Steps\n- [ ] \n`));
  } finally { fs.rmSync(path.join(dir, `.id-${id}`), { force: true }); }
  log(root, who, `#${id} ${title}: created (${head.state})`);
  return { file, id };
}

const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
/** The folder holding the shipped templates (`AGENTS.md`, `VIEWS.md`, `portal.md`, `views/*.html`). */
export const templatesDir = (): string => TEMPLATES;
/** Names of the shipped view templates. */
export const viewTemplates = (): string[] => fs.readdirSync(path.join(TEMPLATES, 'views')).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort();

/** Start a workboard in `root`: `tasks/`, the chosen view templates, `AGENTS.md`, `VIEWS.md`, `portal.md`, `log.md`. Never overwrites; returns what it made. */
export function init(root: string, opts: { views?: string[]; portal?: string } = {}): string[] {
  fs.mkdirSync(path.join(root, 'tasks'), { recursive: true });
  const made: string[] = [];
  const put = (rel: string, text: () => string) => { const to = path.join(root, rel); if (fs.existsSync(to)) return; fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text()); made.push(rel); };
  const have = viewTemplates();
  for (const v of opts.views ?? ['kanban', 'needs-you', 'goals', 'timeline']) if (have.includes(v)) put(`views/${v}.html`, () => fs.readFileSync(path.join(TEMPLATES, 'views', `${v}.html`), 'utf8'));
  for (const f of ['AGENTS.md', 'VIEWS.md']) put(f, () => fs.readFileSync(path.join(TEMPLATES, f), 'utf8'));
  put('portal.md', () => opts.portal ?? fs.readFileSync(path.join(TEMPLATES, 'portal.md'), 'utf8'));
  put('log.md', () => LOG_HEAD);
  return made;
}

const viewName = (name: string) => { const n = name.replace(/\.html$/, ''); if (!/^[\w][\w.-]*$/.test(n)) throw new Error(`bad view name "${name}"`); return n; };

/** Write `views/<name>.html`. An existing view is first kept as `views/.<name>.prev.html` (one step back; older backups are replaced). */
export function writeView(root: string, name: string, html: string): { file: string; prev?: string } {
  const n = viewName(name), dir = path.join(root, 'views'), file = `views/${n}.html`, abs = path.join(root, file);
  fs.mkdirSync(dir, { recursive: true });
  let prev: string | undefined;
  if (fs.existsSync(abs)) { const old = fs.readFileSync(abs, 'utf8'); if (old === html) return { file }; prev = `views/.${n}.prev.html`; fs.writeFileSync(path.join(root, prev), old); }
  fs.writeFileSync(abs, html);
  return prev ? { file, prev } : { file };
}

/** Names of the views in `views/` (backups and other dot files left out). */
export const listViews = (root: string): string[] => { const d = path.join(root, 'views'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.html') && !f.startsWith('.')).map(f => f.slice(0, -5)).sort() : []; };
