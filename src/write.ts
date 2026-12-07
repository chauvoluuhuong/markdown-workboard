import fs from 'node:fs';
import path from 'node:path';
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
  const tasks = load(root);
  const id = tasks.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  const head: Record<string, string> = { id: String(id), title, state: fields.state || 'planning', ...fields };
  const file = `tasks/${String(id).padStart(2, '0')}-${slug(title)}.md`;
  fs.writeFileSync(path.join(root, file), serializeFrontmatter(head, body || `**Done when:** \n\n## Steps\n- [ ] \n`));
  log(root, who, `#${id} ${title}: created (${head.state})`);
  return { file, id };
}
