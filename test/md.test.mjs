import assert from 'node:assert/strict';
import { test } from 'node:test';
import { md } from '../dist/serve/md.js';

test('md: blockquotes hold paragraphs and lists and end at the next plain line', () => {
  assert.equal(md('> one\n> two'), '<blockquote><p>one<br>two</p></blockquote>');
  assert.equal(md('para\n> quote\nafter'), '<p>para</p>\n<blockquote><p>quote</p></blockquote>\n<p>after</p>');
  assert.equal(md('> - a\n> - b\n>\n> text'), '<blockquote><ul>\n<li>a</li>\n<li>b</li>\n</ul>\n<p>text</p></blockquote>');
});

test('md: fenced code is kept as written and escaped', () => {
  assert.equal(md('a\n```md\n---\n# x\n<b>\n```\nb'), '<p>a</p>\n<pre><code>---\n# x\n&lt;b&gt;</code></pre>\n<p>b</p>');
  assert.equal(md('```\nnot closed'), '<pre><code>not closed</code></pre>');
});

test('md: checkboxes, state pills, progress bars, tables, links; raw HTML is escaped', () => {
  assert.match(md('- [x] done\n- [ ] open'), /<li class="todo d"><span class="cb">✓<\/span>done<\/li>\n<li class="todo"><span class="cb"><\/span>open<\/li>/);
  assert.match(md('[[to_check]]'), /<span class="pill to_check">To check<\/span>/);
  assert.match(md('[[progress 2/4]]'), /width:50%/);
  assert.match(md('| a | b |\n|---|---|\n| 1 | 2 |'), /<thead><tr><th>a<\/th><th>b<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td>2<\/td><\/tr><\/tbody>/);
  assert.match(md('[#4 Pay](#task-4) [site](https://x.y)'), /<a href="#task-4">#4 Pay<\/a> <a href="https:\/\/x\.y" target="_blank" rel="noopener">site<\/a>/);
  assert.equal(md('<script>alert(1)</script>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  assert.doesNotMatch(md('[x](javascript:alert(1))'), /href="javascript/);
});
