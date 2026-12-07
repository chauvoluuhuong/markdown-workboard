import { parseQuery, query, val } from './query.js';
import type { Task } from './types.js';

/**
 * Put layer-1 values into layer-2 Markdown before it is rendered.
 *  - `{{field}}`            a field of `self` (frontmatter or derived: steps, needs_you, ready)
 *  - `{{task 4}}`           a link to task 4 with its state: `[#4 Title](#task-4) [[state]]`
 *  - `{{task 4.state}}`     one field of task 4
 *  - `{{count state=doing}}` how many tasks match a query (each task once)
 * Unknown placeholders are left as written, so a viewer can add its own (`{{view …}}`, `{{latest …}}`).
 */
export function fill(src: string, self: Task | null, tasks: Task[], link: (t: Task) => string = t => `#task-${t.id}`, opts: { problems?: string[] } = {}): string {
  const byId = (id: string) => tasks.find(t => t.id === Number(id));
  // every placeholder on its own: one that throws stays as written, marked, and the rest of the file still fills
  const each = (fn: (m: string, ...g: string[]) => string) => (m: string, ...g: string[]) => safely(m, () => fn(m, ...g), opts.problems);
  return src
    .replace(/\{\{\s*count\s+([^}]+)\}\}/g, each((_, f) => String(new Set(query(tasks, parseQuery(f)).flatMap(g => g.tasks)).size)))
    .replace(/\{\{\s*task\s+(\d+)\.(\w+)\s*\}\}/g, each((_, id, k) => { const o = byId(id); return o ? val(o, k) : '?'; }))
    .replace(/\{\{\s*task\s+(\d+)\s*\}\}/g, each((_, id) => { const o = byId(id); return o ? `[#${o.id} ${o.title}](${link(o)}) [[${o.state}]]` : `#${id}?`; }))
    .replace(/\{\{\s*(\w+)\s*\}\}/g, each((m, k) => {
      if (!self) return m;
      if (k in self.labels || ['steps', 'needs_you', 'ready', 'waiting_on', 'id', 'state', 'title', 'priority'].includes(k)) return val(self, k);
      return m;
    }));
}

/** The text a placeholder that failed leaves behind: the placeholder as written, in code, after a ⚠ mark. */
export const problemMark = (placeholder: string): string => `⚠\`${placeholder.replace(/`/g, "'")}\``;

/**
 * Run one placeholder's resolver. On a throw, push `"<placeholder>: <reason>"` to `problems` and return the marked text,
 * so a host's own placeholders (`{{view}}`, `{{latest}}`, `{{log}}`) fail one at a time as well.
 */
export function safely(placeholder: string, resolve: () => string, problems?: string[]): string {
  try { return resolve(); } catch (e) {
    problems?.push(`${placeholder}: ${e instanceof Error ? e.message : String(e)}`);
    return problemMark(placeholder);
  }
}
