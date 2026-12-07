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
export function fill(src: string, self: Task | null, tasks: Task[], link: (t: Task) => string = t => `#task-${t.id}`): string {
  const byId = (id: string) => tasks.find(t => t.id === Number(id));
  return src
    .replace(/\{\{\s*count\s+([^}]+)\}\}/g, (_, f: string) => String(new Set(query(tasks, parseQuery(f)).flatMap(g => g.tasks)).size))
    .replace(/\{\{\s*task\s+(\d+)\.(\w+)\s*\}\}/g, (_, id: string, k: string) => { const o = byId(id); return o ? val(o, k) : '?'; })
    .replace(/\{\{\s*task\s+(\d+)\s*\}\}/g, (_, id: string) => { const o = byId(id); return o ? `[#${o.id} ${o.title}](${link(o)}) [[${o.state}]]` : `#${id}?`; })
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (m: string, k: string) => {
      if (!self) return m;
      if (k in self.labels || ['steps', 'needs_you', 'ready', 'waiting_on', 'id', 'state', 'title', 'priority'].includes(k)) return val(self, k);
      return m;
    });
}
