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
/** The folder holding the shipped templates (`AGENTS.md`, `VIEWS.md`, `portal.md`, `views/<slug>/`). */
export const templatesDir = (): string => TEMPLATES;
/** Slugs of the shipped view templates. */
export const viewTemplates = (): string[] => listViews(TEMPLATES).map(v => v.slug);

/** Start a workboard in `root`: `tasks/`, the chosen view templates (each a folder), `AGENTS.md`, `VIEWS.md`, `portal.md`, `log.md`. Never overwrites; returns what it made. */
export function init(root: string, opts: { views?: string[]; portal?: string } = {}): string[] {
  fs.mkdirSync(path.join(root, 'tasks'), { recursive: true });
  const made: string[] = [];
  const put = (rel: string, text: () => string) => { const to = path.join(root, rel); if (fs.existsSync(to)) return; fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text()); made.push(rel); };
  const have = viewTemplates();
  // a view the board already has (as a folder or a flat file) is left alone
  for (const v of opts.views ?? ['kanban', 'needs-you', 'goals', 'timeline']) if (have.includes(v) && !viewFile(root, v)) for (const f of ['index.html', 'README.md']) put(`views/${v}/${f}`, () => fs.readFileSync(path.join(TEMPLATES, 'views', v, f), 'utf8'));
  for (const f of ['AGENTS.md', 'VIEWS.md']) put(f, () => fs.readFileSync(path.join(TEMPLATES, f), 'utf8'));
  put('portal.md', () => opts.portal ?? fs.readFileSync(path.join(TEMPLATES, 'portal.md'), 'utf8'));
  put('log.md', () => LOG_HEAD);
  return made;
}

const SLUG = /^\w[\w.-]*$/;
const viewSlug = (name: string) => { const n = name.replace(/\/?(index)?\.html$/, '').replace(/\/$/, ''); if (!SLUG.test(n) || n.includes('..')) throw new Error(`bad view name "${name}"`); return n; };
/** "needs-you" → "Needs you": the name a README gets when nobody gave one. */
const nameOf = (slug: string) => { const w = slug.replace(/[-_.]+/g, ' ').trim(); return w.charAt(0).toUpperCase() + w.slice(1); };
const readmeText = (name: string, description: string, body = '') => serializeFrontmatter({ name, description: description.replace(/\s*\n\s*/g, ' ') }, body);

/** A view of a board: its slug (the folder or file name, used in `{{view <slug>}}`), the name a selector shows, a one-line description, and its HTML file. */
export interface ViewInfo { slug: string; name: string; description: string; file: string }

/**
 * The views in `views/`, by slug. A view is a folder `views/<slug>/` with `index.html` and a `README.md` whose frontmatter has
 * `name:` and `description:`; a flat `views/<slug>.html` still works (name = slug, no description). When both exist the folder
 * is used. Dot files and folders (backups) are left out, and so is a folder without `index.html` (`checkViews` reports it).
 */
export function listViews(root: string): ViewInfo[] {
  const d = path.join(root, 'views');
  if (!fs.existsSync(d)) return [];
  const out = new Map<string, ViewInfo>();
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory() && SLUG.test(e.name) && fs.existsSync(path.join(d, e.name, 'index.html'))) {
      const rm = path.join(d, e.name, 'README.md');
      const head = fs.existsSync(rm) ? parseFrontmatter(fs.readFileSync(rm, 'utf8')).head : {};
      out.set(e.name, { slug: e.name, name: head.name || e.name, description: head.description || '', file: `views/${e.name}/index.html` });
    } else if (e.isFile() && e.name.endsWith('.html')) {
      const slug = e.name.slice(0, -5);
      if (SLUG.test(slug) && !out.has(slug)) out.set(slug, { slug, name: slug, description: '', file: `views/${e.name}` });
    }
  }
  return [...out.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

/** The file of view `slug` relative to `root` (`views/<slug>/index.html`, else `views/<slug>.html`), or undefined. */
export function viewFile(root: string, slug: string): string | undefined {
  if (!SLUG.test(slug) || slug.includes('..')) return undefined;
  for (const rel of [`views/${slug}/index.html`, `views/${slug}.html`]) if (fs.existsSync(path.join(root, rel))) return rel;
  return undefined;
}

/**
 * Write view `slug` as a folder: `views/<slug>/index.html`, and `README.md` with `name:` and `description:` (from `meta`, or
 * kept when it exists; a new one is named after the slug). The old `index.html` is first kept as `views/<slug>/.prev.html`
 * (one step back; an older backup is replaced). A flat `views/<slug>.html` moves into the folder: it becomes the `.prev.html`.
 */
export function writeView(root: string, name: string, html: string, meta: { name?: string; description?: string } = {}): { file: string; prev?: string; readme?: string } {
  const slug = viewSlug(name), dir = path.join(root, 'views', slug), file = `views/${slug}/index.html`, abs = path.join(root, file);
  const flat = path.join(root, 'views', `${slug}.html`);
  fs.mkdirSync(dir, { recursive: true });
  const r: { file: string; prev?: string; readme?: string } = { file };
  const old = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : fs.existsSync(flat) ? fs.readFileSync(flat, 'utf8') : undefined;
  if (old !== undefined && old !== html) { r.prev = `views/${slug}/.prev.html`; fs.writeFileSync(path.join(root, r.prev), old); }
  if (old !== html || !fs.existsSync(abs)) fs.writeFileSync(abs, html);
  if (fs.existsSync(flat)) fs.rmSync(flat);
  // the README: made when missing; changed only for the fields given, its body kept
  const rm = path.join(dir, 'README.md'), had = fs.existsSync(rm) ? fs.readFileSync(rm, 'utf8') : undefined;
  const cur = had === undefined ? undefined : parseFrontmatter(had);
  const text = readmeText(meta.name ?? (cur?.head.name || nameOf(slug)), meta.description ?? cur?.head.description ?? '', cur?.body ?? '');
  if (had === undefined || ((meta.name !== undefined || meta.description !== undefined) && text !== had)) { fs.writeFileSync(rm, text); r.readme = `views/${slug}/README.md`; }
  return r;
}

/** Problems with the views: a folder without `index.html`, a README missing or without `name:` / `description:`, a view both flat and a folder. */
export function checkViews(root: string): string[] {
  const d = path.join(root, 'views'), out: string[] = [];
  if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.') || !e.isDirectory()) continue;
    const at = `views/${e.name}/`;
    if (!SLUG.test(e.name)) { out.push(`${at}: the folder name is not a slug (letters, digits, - _ .)`); continue; }
    if (!fs.existsSync(path.join(d, e.name, 'index.html'))) out.push(`${at}: no index.html (the view)`);
    const rm = path.join(d, e.name, 'README.md');
    if (!fs.existsSync(rm)) { out.push(`${at}: no README.md (name: and description:)`); continue; }
    const { head } = parseFrontmatter(fs.readFileSync(rm, 'utf8'));
    if (!head.name) out.push(`${at}README.md: missing name: (what the selector shows)`);
    else if (head.name.split(/\s+/).length > 3) out.push(`${at}README.md: name "${head.name}" is longer than 3 words`);
    if (!head.description) out.push(`${at}README.md: missing description: (the question it answers)`);
    if (fs.existsSync(path.join(d, `${e.name}.html`))) out.push(`views/${e.name}.html: also a folder views/${e.name}/; the folder is used`);
  }
  return out;
}
