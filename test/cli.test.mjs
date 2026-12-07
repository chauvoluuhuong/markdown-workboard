import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const run = (...args) => execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('cli: init, new, set, list, check, view add on a fresh board', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'workboard-cli-')), 'board');
  assert.match(run('init', dir), /workboard ready/);
  for (const f of ['AGENTS.md', 'VIEWS.md', 'portal.md', 'log.md', 'views/kanban.html', 'views/needs-you.html']) assert.ok(fs.existsSync(path.join(dir, f)), f);

  assert.equal(run('new', 'Write the landing page', 'by=Claude', 'goal=Launch', '--root', dir).trim(), '#1 tasks/01-write-the-landing-page.md');
  run('new', 'Take payments', 'after=1', '--root', dir);
  assert.equal(run('set', '2', 'state=doing', 'by=Codex', '--root', dir, '--who', 'Codex').trim(), '#2 state: planning → doing\n#2 by: ∅ → Codex');
  assert.equal(run('set', '2', 'state=doing', '--root', dir).trim(), 'nothing changed');

  const list = run('list', 'state!=done', '--root', dir);
  assert.match(list, /#\s+1\s+planning\s+Write the landing page {2}· Claude\n/);
  assert.match(list, /#\s+2\s+doing\s+Take payments {2}· Codex {2}· waits on #1\n/);
  assert.match(run('list', 'group:goal', '--root', dir), /\nLaunch \(1\)\n/);

  assert.equal(run('check', '--root', dir).trim(), 'ok');
  fs.writeFileSync(path.join(dir, 'tasks', '09-bad.md'), '---\nid: 2\ntitle: Dup\nstate: started\n---\n');
  const bad = spawnSync(process.execPath, [cli, 'check', '--root', dir], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /id 2 is also used/);
  assert.match(bad.stdout, /unknown state "started"/);

  assert.equal(run('view', 'add', 'runs', 'mornings', '--root', dir).trim(), 'views/mornings.html');
  assert.equal(spawnSync(process.execPath, [cli, 'view', 'add', 'runs', 'mornings', '--root', dir]).status, 1, 'no overwrite without --force');
  assert.match(fs.readFileSync(path.join(dir, 'log.md'), 'utf8'), / · Codex · #2 Take payments: state planning → doing, by ∅ → Codex/);
});

test('cli: --help and unknown commands', () => {
  assert.match(run('--help'), /workboard init/);
  const r = spawnSync(process.execPath, [cli, 'nope'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown command "nope"/);
});
