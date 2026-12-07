import fs from 'node:fs';
import path from 'node:path';
import { LABEL, PRIORITIES, STATES, type Priority, type State, type Task } from './types.js';

/** Split a Markdown file into its `key: value` frontmatter and its body. No YAML beyond one scalar per line. */
export function parseFrontmatter(src: string): { head: Record<string, string>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) return { head: {}, body: src };
  const head: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (kv) head[kv[1]] = unquote(kv[2].trim());
  }
  return { head, body: m[2] };
}

/** `"…"` is a JSON string (escapes allowed), `'…'` is taken as written. */
function unquote(v: string): string {
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  return /^'.*'$/.test(v) ? v.slice(1, -1) : v;
}

/** Write a frontmatter block back. Keeps the key order given; quotes a value only when it would not read back as written. */
export function serializeFrontmatter(head: Record<string, string>, body: string): string {
  const lines = Object.entries(head).map(([k, v]) => (v === '' ? `${k}:` : `${k}: ${/^\s|\s$|^["']|\n|\r/.test(v) ? JSON.stringify(v) : v}`));
  return `---\n${lines.join('\n')}\n---\n${body}`;
}

const ids = (s: string) => s.split(',').map(x => Number(x.trim())).filter(n => Number.isInteger(n) && n > 0);

/** Turn one file into a Task. Derived fields that depend on other tasks (`waiting_on`, `ready`) are filled by `resolve`. */
export function parseTask(file: string, src: string): Task {
  const { head, body } = parseFrontmatter(src);
  const problem = /^---\r?\n/.test(src) && !Object.keys(head).length ? 'the frontmatter is not closed by a --- line'
    : !/^---\r?\n/.test(src) ? 'no frontmatter (the file must start with a --- line)' : undefined;
  // a step is a checkbox with text; an empty `- [ ]` is a placeholder
  const all = (body.match(/^[ \t]*[-*] \[[ xX]\][ \t]+\S/gm) || []).length;
  const done = (body.match(/^[ \t]*[-*] \[[xX]\][ \t]+\S/gm) || []).length;
  const next = ((body.match(/^[ \t]*[-*] \[ \][ \t]+(\S.*)$/m) || [])[1] || '').trim();
  const state = (STATES as readonly string[]).includes(head.state) ? (head.state as State) : 'planning';
  const needs_you = head.needs_you !== undefined
    ? !/^(no|false|0)$/i.test(head.needs_you)
    : ['waiting', 'blocked', 'to_check'].includes(state) || /needs you|waiting for you|cần anh|chờ anh|cần bạn|chờ bạn/i.test(next);
  return {
    file,
    id: Number(head.id) || 0,
    title: head.title || path.basename(file, '.md'),
    state,
    labels: head,
    by: head.by || '',
    due: head.due || '',
    priority: (PRIORITIES as readonly string[]).includes(head.priority) ? (head.priority as Priority) : 'normal',
    after: ids(head.after || ''),
    waiting_on: [],
    ready: false,
    steps: { done, all },
    next: next.replace(/\s+[—-]\s+.*$/, ''),
    needs_you,
    body,
    ...(problem ? { problem } : {}),
  };
}

/** A task that stands for a file that could not be read at all, so a board still lists it. */
function broken(file: string, reason: string): Task {
  return { file, id: 0, title: path.basename(file, '.md'), state: 'planning', labels: {}, by: '', due: '', priority: 'normal', after: [], waiting_on: [], ready: false, steps: { done: 0, all: 0 }, next: '', needs_you: false, body: '', problem: reason };
}

/** Fill the fields that depend on the other tasks. */
export function resolve(tasks: Task[]): Task[] {
  const byId = new Map(tasks.map(t => [t.id, t]));
  for (const t of tasks) {
    t.waiting_on = t.after.filter(id => { const o = byId.get(id); return !o || o.state !== 'done'; });
    t.ready = t.waiting_on.length === 0 && (t.state === 'planning' || t.state === 'ready');
  }
  return tasks;
}

/** Read every `tasks/*.md` under `root`, sorted by file name. */
export function load(root: string): Task[] {
  const dir = path.join(root, 'tasks');
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort();
  // one file at a time: a file that cannot be read becomes a task with its problem, the rest of the board still loads
  return resolve(files.map(f => { try { return parseTask(`tasks/${f}`, fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return broken(`tasks/${f}`, `cannot be read: ${(e as Error).message}`); } }));
}

/** Problems a human should fix: duplicate or missing ids, unknown states, `after` pointing nowhere. */
export function check(tasks: Task[]): string[] {
  const out: string[] = [];
  const seen = new Map<number, string>();
  for (const t of tasks) {
    if (t.problem) { out.push(`${t.file}: ${t.problem}`); continue; }
    if (!t.id) out.push(`${t.file}: missing or invalid id`);
    else if (seen.has(t.id)) out.push(`${t.file}: id ${t.id} is also used by ${seen.get(t.id)}`);
    else seen.set(t.id, t.file);
    if (!t.labels.title) out.push(`${t.file}: missing title`);
    if (t.labels.state && !(STATES as readonly string[]).includes(t.labels.state)) out.push(`${t.file}: unknown state "${t.labels.state}" (one of ${STATES.join(', ')})`);
    if (t.labels.priority && t.priority !== t.labels.priority) out.push(`${t.file}: unknown priority "${t.labels.priority}"`);
    if (t.labels.due && !/^\d{4}-\d{2}-\d{2}$/.test(t.labels.due)) out.push(`${t.file}: due should be YYYY-MM-DD`);
    for (const id of t.after) if (!tasks.some(o => o.id === id)) out.push(`${t.file}: after ${id} names no task`);
    if (t.after.includes(t.id)) out.push(`${t.file}: waits on itself`);
  }
  return out;
}

export const stateLabel = (s: string): string => (LABEL as Record<string, string>)[s] || s;
