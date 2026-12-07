// A small Markdown renderer for the reference viewer: headings, lists, checkboxes, quotes, tables, code blocks, inline marks,
// plus two workboard marks: [[state]] pills and [[progress a/b]] bars. No raw HTML goes through.
import { LABEL } from '../types.js';

export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export const pill = (w: string, cls?: string): string => `<span class="pill ${cls || w.replace(/ /g, '_')}">${esc((LABEL as Record<string, string>)[w] || w)}</span>`;
export const bar = (a: number, b: number, live = false): string => `<span class="bar${live ? ' live' : ''}"><i style="width:${b ? Math.round((a / b) * 100) : 0}%"></i></span><small class="bart">${a}/${b}</small>`;

export function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[\[progress (\d+)\/(\d+)\]\]/g, (_, a, b) => bar(+a, +b))
    .replace(/\[\[([a-z_][a-z_ ]*)\]\]/g, (_, w) => pill(w.trim()))
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\[([^\]]+)\]\((#[\w.\-/%]+)\)/g, '<a href="$2">$1</a>');
}

export function md(src: string): string {
  const out: string[] = []; let list: string | null = null, para: string[] = [], quote: string[] = [], table: string[][] = [], code: string[] | null = null;
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = [];
    if (list) out.push(`</${list}>`); list = null;
    if (quote.length) out.push(`<blockquote>${md(quote.join('\n'))}</blockquote>`); quote = [];
    if (table.length) { const [h, ...rows] = table.filter(r => !r.every(c => /^:?-+:?$/.test(c))); out.push(`<table><thead><tr>${h.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); table = []; }
  };
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    // fenced code: everything up to the closing fence, as written
    if (code) { if (/^\s*```/.test(raw)) { out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`); code = null; } else code.push(raw); continue; }
    if (/^\s*```/.test(raw)) { flush(); code = []; continue; }
    const l = raw.trimEnd();
    if (!l.trim()) { flush(); continue; }
    if (/^>\s?/.test(l)) { if (para.length || list || table.length) flush(); quote.push(l.replace(/^>\s?/, '')); continue; }
    if (quote.length) flush();
    if (/^\|.*\|$/.test(l)) { if (para.length || list) flush(); table.push(l.slice(1, -1).split('|').map(c => c.trim())); continue; }
    if (table.length) flush();
    const h = /^(#{1,4})\s+(.*)$/.exec(l); if (h) { flush(); out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`); continue; }
    if (/^---+$/.test(l)) { flush(); out.push('<hr>'); continue; }
    const li = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(l);
    if (li) {
      const tag = /^\s*\d/.test(l) ? 'ol' : 'ul';
      if (list !== tag) { if (para.length || list) flush(); out.push(`<${tag}>`); list = tag; }
      const box = /^\[([ xX])\]\s+(.*)$/.exec(li[1]);
      out.push(box ? `<li class="todo${box[1] !== ' ' ? ' d' : ''}"><span class="cb">${box[1] !== ' ' ? '✓' : ''}</span>${inline(box[2])}</li>` : `<li>${inline(li[1])}</li>`);
      continue;
    }
    if (list) flush();
    para.push(l);
  }
  flush();
  if (code) out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
  return out.join('\n');
}
