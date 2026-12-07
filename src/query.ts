// Shared by the Node core and the browser runtime (scripts/build-runtime.mjs inlines this file), so: no imports except types.
import type { Group, Query, Task } from './types.js';

const STATE_ORDER = ['planning', 'ready', 'doing', 'to_check', 'done', 'waiting', 'blocked', 'failed'];
const STATE_LABEL: Record<string, string> = { planning: 'Planning', ready: 'Ready', doing: 'Doing', to_check: 'To check', done: 'Done', waiting: 'Waiting', blocked: 'Blocked', failed: 'Failed' };
const RANK: Record<string, number> = { high: 0, normal: 1, low: 2 };

/** The value of a field as a string: a frontmatter label, or a derived field (`steps`, `needs_you`, `waiting_on`, `ready`). */
export function val(t: Task, k: string): string {
  if (k === 'needs_you') return t.needs_you ? 'yes' : 'no';
  if (k === 'ready') return t.ready ? 'yes' : 'no';
  if (k === 'waiting_on') return t.waiting_on.length ? 'yes' : 'no';
  if (k === 'steps') return `${t.steps.done}/${t.steps.all}`;
  if (k === 'id') return String(t.id);
  if (k === 'state') return t.state;
  if (k === 'priority') return t.priority;
  if (k in t.labels) return t.labels[k];
  const v = (t as unknown as Record<string, unknown>)[k];
  return v === undefined || v === null || typeof v === 'object' ? '' : String(v);
}

/** `key=a,b` / `key!=a`; a filter that does not parse is ignored. */
export function matches(t: Task, filter: string): boolean {
  const m = /^([\w-]+)\s*(!=|=)\s*(.*)$/.exec(filter.trim());
  if (!m) return true;
  const wanted = m[3].split(',').map(s => s.trim());
  const mine = val(t, m[1]).split(',').map(s => s.trim());
  const hit = mine.some(v => wanted.includes(v));
  return m[2] === '=' ? hit : !hit;
}

function sortKey(t: Task, k: string): number | string {
  if (k === 'priority') return RANK[t.priority] ?? 1;
  if (k === 'order') return Number(t.labels.order) || 999;
  if (k === 'id') return t.id;
  if (k === 'state') return STATE_ORDER.indexOf(t.state);
  return val(t, k);
}

/**
 * Filter, sort and group. Without `group` there is one group with key ''. Grouping by `state` returns the five main
 * columns even when empty, then waiting/blocked/failed when they have tasks. A task without the group field goes in '—'.
 */
export function query(tasks: Task[], q: Query = {}): Group[] {
  let list = tasks.filter(t => (q.filter || []).every(f => matches(t, f)));
  if (q.sort) {
    const desc = q.sort.startsWith('-'), k = q.sort.replace(/^-/, '');
    list = [...list].sort((a, b) => {
      const x = sortKey(a, k), y = sortKey(b, k);
      if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1; // a task without the field goes last, either direction
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return desc ? -r : r;
    });
  }
  const by = new Map<string, Task[]>();
  for (const t of list) {
    const keys = q.group ? val(t, q.group).split(',').map(s => s.trim()).filter(Boolean) : [''];
    for (const k of keys.length ? keys : ['—']) (by.get(k) || by.set(k, []).get(k)!).push(t);
  }
  const met = [...by.keys()];
  const order = q.order && q.order.length ? q.order : q.group === 'state' ? STATE_ORDER : met;
  if (q.group === 'state' && !(q.order && q.order.length)) for (const s of ['planning', 'ready', 'doing', 'to_check', 'done']) if (!by.has(s)) by.set(s, []);
  const keys = [...order.filter(k => by.has(k)), ...met.filter(k => !order.includes(k))];
  return keys.map(key => ({ key, label: q.group === 'state' ? STATE_LABEL[key] || key : key, tasks: by.get(key) || [] }));
}

/** Parse the one-line form used in `{{count …}}` and on the CLI: `state=doing by=Scout goal="Launch the course" sort:-due group:goal`. */
export function parseQuery(s: string): Query {
  const q: Query = { filter: [] };
  // a value with spaces is quoted: goal="Launch the course"
  for (const w of (s.match(/(?:[^\s"]+|"[^"]*")+/g) || []).map(x => x.replace(/"/g, ''))) {
    const kv = /^(sort|group|order):(.*)$/.exec(w);
    if (!kv) q.filter!.push(w);
    else if (kv[1] === 'order') q.order = kv[2].split(',').map(x => x.trim()).filter(Boolean);
    else q[kv[1] as 'sort' | 'group'] = kv[2];
  }
  return q;
}
