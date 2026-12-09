// Runs inside a view's sandboxed iframe (served as /workboard/runtime.js). No imports: scripts/build-runtime.mjs
// concatenates dist/query.js (export keywords stripped) and this file into one classic script.
// Globals a view gets: query, val, matches, parseQuery, STATES, LABEL, ui, host, and onData(data, changes) is called by the host.
import type { Changes, Task, WorkboardData } from './types.js';

declare const query: unknown; // provided by query.js in the same script
declare function onData(data: WorkboardData, changes: Changes): void;

const STATES = ['planning', 'ready', 'doing', 'to_check', 'done', 'waiting', 'blocked', 'failed'];
const LABEL: Record<string, string> = { planning: 'Planning', ready: 'Ready', doing: 'Doing', to_check: 'To check', done: 'Done', waiting: 'Waiting', blocked: 'Blocked', failed: 'Failed' };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const pill = (s: string, cls?: string) => `<span class="pill ${cls || s.replace(/ /g, '_')}">${esc(LABEL[s] || s)}</span>`;
const bar = (a: number, b: number, live = false) => `<span class="bar${live ? ' live' : ''}"><i style="width:${b ? Math.round((a / b) * 100) : 0}%"></i></span><small class="bart">${a}/${b}</small>`;
const who = (t: Task) => (t.by ? `<span class="pix ${/claude/i.test(t.by) ? 'claude' : /codex|gpt/i.test(t.by) ? 'codex' : 'you'}" title="${esc(t.by)}">${esc(t.by[0])}</span>` : '');
const chips = (t: Task) => (t.priority === 'high' ? '<span class="chip bad">!</span>' : t.priority === 'low' ? '<span class="chip">low</span>' : '')
  + (t.waiting_on.length && t.state !== 'done' ? `<span class="chip" title="waits on">⇠ ${t.waiting_on.map(i => '#' + i).join(' ')}</span>` : '')
  + (t.needs_you && t.state !== 'done' ? '<span class="chip warn">needs you</span>' : t.state === 'doing' ? '<span class="chip ok"><i class="dot"></i>working</span>' : '');
const problemCard = (t: Task) => `<div class="tcard problem" style="border-color:var(--bad)"><div class="meta"><span class="tid">${esc(t.file)}</span></div><div class="tt">⚠ ${esc(t.title)}</div><div class="meta" style="color:var(--bad)">${esc(t.problem)}</div></div>`;
/** The task card every template uses. Keep it: it is what makes views look like one app. */
const card = (t: Task) => t.problem ? problemCard(t) : `<a class="tcard${t.state === 'doing' ? ' working' : ''}${t.needs_you && t.state !== 'done' ? ' asking' : ''}" href="#" data-open="${t.id}">
  <div class="meta"><span class="tid">#${t.id}</span>${chips(t)}<span class="sp"></span>${who(t)}</div>
  <div class="tt">${esc(t.title)}</div>
  ${t.steps.all ? `<div class="pbar${t.state === 'doing' ? ' live' : ''}"><i style="width:${Math.round((t.steps.done / t.steps.all) * 100)}%"></i></div>` : ''}
  <div class="meta"><span>${t.steps.done}/${t.steps.all} steps</span>${t.labels.goal ? `<span class="gdot" title="${esc(t.labels.goal)}"></span>` : ''}<span class="sp"></span><span>${esc(t.due.slice(5))}</span></div>
  ${t.next && t.state !== 'done' ? `<div class="live-line"><span>›</span><span>${esc(t.next)}</span></div>` : ''}</a>`;
/** One row for a list. */
const row = (t: Task, what?: string) => `<a class="need" href="#" data-open="${t.id}"><span class="kind ${t.state}">${esc(LABEL[t.state])}</span><div><b>#${t.id} ${esc(t.title)}</b>${chips(t)}<div class="need-what">${esc(what ?? (t.next || (t.state === 'done' ? '' : 'waiting for your check')))}${t.by ? ` · ${esc(t.by)}` : ''}</div></div><span class="muted">${esc(t.due.slice(5))}</span></a>`;
const ui = { esc, pill, bar, who, chips, card, row };

const host = {
  /** Open a task page in the host. */
  open: (id: number | string) => parent.postMessage({ t: 'open', id: Number(id) }, '*'),
  /** Go to another view by name. */
  view: (name: string) => parent.postMessage({ t: 'view', name }, '*'),
};

// Delegate clicks on anything with data-open to host.open, so templates stay plain HTML.
addEventListener('click', e => {
  const a = (e.target as HTMLElement).closest('[data-open]') as HTMLElement | null;
  if (a) { e.preventDefault(); host.open(a.dataset.open!); }
});
// Tell the host how tall the content is (the body, not the frame, so a frame can also shrink). The host may ask again
// with {t:'size?'} in case it was not listening yet when the first message went out.
const size = () => parent.postMessage({ t: 'size', h: Math.ceil(document.body ? document.body.getBoundingClientRect().height : 0) }, '*');
// Data arrives inline (window.__DATA__) or by message {t:'data', data, changes?}; onData runs once the view's own script is in place.
// A view whose own script fails (a syntax error, a throw at load) shows the error in its own frame; the page around it is untouched.
const shown = new Set<string>();
const showError = (msg: string) => {
  if (shown.has(msg)) return; shown.add(msg);
  const put = () => { document.body.insertAdjacentHTML('beforeend', `<p class="empty view-error" style="color:var(--bad)">⚠ View error: ${esc(msg)}</p>`); size(); };
  if (document.body) put(); else addEventListener('DOMContentLoaded', put);
};
addEventListener('error', e => showError((e as ErrorEvent).message || 'script error'));
// `changes` says what moved since the data the view had before: nothing on the first call, then whatever the host's watch reported.
const run = (d: WorkboardData | undefined, c?: Changes) => {
  if (!d || typeof onData !== 'function') return;
  try { onData(d, { added: [], removed: [], changed: [], files: [], ...c }); } catch (err) { showError((err as Error).message); }
  size();
};
addEventListener('DOMContentLoaded', () => {
  new ResizeObserver(size).observe(document.body);
  run((window as unknown as { __DATA__?: WorkboardData }).__DATA__);
});
addEventListener('message', e => {
  if (e.data && e.data.t === 'data') run(e.data.data, e.data.changes);
  else if (e.data && e.data.t === 'size?') size();
});
void query; void STATES; void ui; void host;
