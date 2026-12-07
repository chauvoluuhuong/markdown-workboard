// Everything a host needs to run a view: the data snapshot, the runtime script and the frame document.
// A host puts `viewDocument(...)` in `<iframe sandbox="allow-scripts" srcdoc="…">`: theme, runtime and data are inline,
// so the frame needs no network at all and its CSP can forbid every fetch.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEME } from './serve/css.js';
import { load } from './task.js';
import type { WorkboardData } from './types.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let cached: string | undefined;

/** The view runtime as one classic script (query, val, matches, parseQuery, STATES, LABEL, ui, host). */
export function runtimeScript(): string {
  return (cached ??= fs.readFileSync(path.join(here, 'runtime.js'), 'utf8'));
}

/** The CSP every view frame carries: inline script and style only, no network. */
export const VIEW_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";

/** Read a workboard into the shape views receive. */
export function snapshot(root: string): WorkboardData {
  const read = (f: string) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '');
  const tasks = load(root);
  return {
    title: (read('portal.md').match(/^#\s+(.+)$/m) || [])[1] || path.basename(path.resolve(root)),
    tasks,
    log: (read('log.md').match(/^- .+$/gm) || []).map(l => l.slice(2)),
    goals: [...new Set(tasks.map(t => t.labels.goal).filter(Boolean))],
  };
}

const noClose = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1');

/** The full HTML document for one view: CSP, theme, runtime, data, then the view file as written. `opts.css` is added after the theme (a host's own tokens). */
export function viewDocument(viewHtml: string, data: WorkboardData, opts: { css?: string } = {}): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${VIEW_CSP}">`
    + `<style>${THEME}${(opts.css || '').replace(/<\/style/gi, '<\\/style')}</style><script>${noClose(runtimeScript())}</script><script>window.__DATA__=${JSON.stringify(data).replace(/</g, '\\u003c')}</script></head><body>\n`
    + viewHtml + '\n</body></html>';
}
