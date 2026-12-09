import fs from 'node:fs';
import path from 'node:path';
import type { Changes, Task, WorkboardData } from './types.js';
import { snapshot } from './view.js';

/** What changed between two lists of tasks, by id: a new file is `added`, a deleted one `removed`, and a task whose labels or body differ is `changed` with the names of what differs (`from` / `to` when it is the state). */
export function diff(before: Task[], after: Task[]): Changes {
  const was = new Map(before.map(t => [t.id, t])), now = new Map(after.map(t => [t.id, t]));
  const changed: Changes['changed'] = [];
  for (const t of after) {
    const o = was.get(t.id);
    if (!o) continue;
    const fields = [...new Set([...Object.keys(o.labels), ...Object.keys(t.labels)])].filter(k => o.labels[k] !== t.labels[k]);
    if (o.body !== t.body) fields.push('body');
    if (fields.length) changed.push({ id: t.id, fields, ...(o.state !== t.state ? { from: o.state, to: t.state } : {}) });
  }
  return { added: after.filter(t => !was.has(t.id)).map(t => t.id), removed: before.filter(t => !now.has(t.id)).map(t => t.id), changed, files: [] };
}

/**
 * Watch a board. Whenever a file under `root` changes, `onChange` gets (debounced) the board as views receive it and
 * what changed since the last call. Dot files (a `.prev` backup, an id claim, `.git`) are not changes. Returns a stop function; the watch also stops by itself when `root` goes away.
 */
export function watch(root: string, onChange: (data: WorkboardData, changes: Changes) => void, debounceMs = 120): () => void {
  let timer: NodeJS.Timeout | undefined;
  let prev = snapshot(root).tasks;
  const files = new Set<string>();
  let stop = () => {};
  const fire = () => {
    if (!fs.existsSync(root)) return stop(); // the board itself is gone: say nothing (it is not "every task removed") and stop
    let data: WorkboardData;
    try { data = snapshot(root); } catch { return; } // a file caught half-written or just deleted: the next event brings the board
    const changes = { ...diff(prev, data.tasks), files: [...files].sort() };
    prev = data.tasks; files.clear();
    onChange(data, changes);
  };
  const w = fs.watch(root, { recursive: true }, (_, f) => {
    const file = f ? String(f).split(path.sep).join('/') : '';
    if (file && file.split('/').some(p => p.startsWith('.'))) return;
    if (file) files.add(file);
    clearTimeout(timer); timer = setTimeout(fire, debounceMs);
  });
  stop = () => { clearTimeout(timer); w.close(); };
  // where the platform reports a vanished folder as 'error', unheard that would end the host's process. The watch just stops.
  w.on('error', stop);
  return () => stop();
}
