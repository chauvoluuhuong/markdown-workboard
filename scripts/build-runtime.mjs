// dist/runtime.js = dist/query.js + dist/runtime.js as one classic script (no modules inside a sandboxed srcdoc frame).
import fs from 'node:fs';
const strip = s => s.replace(/^export \{[^}]*\};?\s*$/gm, '').replace(/^export /gm, '').replace(/^import .*$/gm, '').replace(/^\/\/# sourceMappingURL.*$/gm, '');
const q = strip(fs.readFileSync('dist/query.js', 'utf8'));
const r = strip(fs.readFileSync('dist/runtime.js', 'utf8'));
fs.writeFileSync('dist/runtime.js', `/* markdown-workboard view runtime */\n(() => {\n${q}\n${r}\nObject.assign(window, { query, val, matches, parseQuery, STATES, LABEL, ui, host });\n})();\n`);
console.log('dist/runtime.js built');
