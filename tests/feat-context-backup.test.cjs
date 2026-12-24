'use strict';
// #143: the memory backup copies notes to a private repository, and refuses in code whenever that would be unsafe.

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cleanup } = require('./helpers.cjs');
const { gitOrThrow } = require('./helpers/git-fixture.cjs');
const { stubProjectContext } = require('./helpers/project-context-stub.cjs');

const B = require(path.join(__dirname, '..', 'gsd-core', 'bin', 'lib', 'context-backup.cjs'));
const NOW = Date.parse('2026-03-01T12:00:00Z');
const FAKE_KEY = ['sk', 'a1B2'.repeat(6)].join('-');
const says = (visibility) => () => ({ visibility });

// A project with notes, a clone whose fetch address is a local bare repository, and a push address set per test.
function world(t, notes = { 'MEMORY.md': '- [a](a.md)\n', 'a.md': 'first\r\nline\n' }) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-backup-')));
  t.after(() => cleanup(root));
  const saved = process.env.CLAUDE_CONFIG_DIR;
  delete process.env.CLAUDE_CONFIG_DIR;
  t.after(() => { if (saved !== undefined) process.env.CLAUDE_CONFIG_DIR = saved; });
  const at = (...p) => path.join(root, ...p);
  const [project, repo, bare] = [at('project'), at('clone'), at('remote.git')];
  fs.mkdirSync(project);
  gitOrThrow(['init', '-q', '--bare', '-b', 'main', bare], { cwd: root });
  gitOrThrow(['init', '-q', '-b', 'main', repo], { cwd: root });
  for (const [k, v] of [['user.name', 'T'], ['user.email', 't@example.com'], ['commit.gpgsign', 'false'],
    ['remote.origin.url', bare], ['remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*']]) gitOrThrow(['config', k, v], { cwd: repo });
  const ctx = stubProjectContext(project);
  const memory = path.join(path.dirname(B.setupFile(ctx, root)), 'memory');
  fs.mkdirSync(memory, { recursive: true });
  const put = (name, body) => { fs.mkdirSync(path.dirname(path.join(memory, name)), { recursive: true }); fs.writeFileSync(path.join(memory, name), body); };
  for (const [n, body] of Object.entries(notes)) put(n, body);
  const setup = () => B.configure(ctx, { choice: 'private-repo', repo, name: 'demo' }, { home: root, now: NOW });
  const run = (visibility = 'private', now = NOW) => B.runBackup(ctx, { home: root, now, confirm: says(visibility) });
  const remote = () => { try { return gitOrThrow(['ls-tree', '-r', '--name-only', 'main'], { cwd: bare }).trim().split('\n').filter(Boolean); } catch { return []; } };
  const status = () => JSON.parse(fs.readFileSync(path.join(repo, '.git', 'gsd-backup-demo.json'), 'utf8'));
  return { root, at, project, repo, bare, ctx, memory, put, setup, run, remote, status };
}

describe('#143 context backup', () => {
  test('notes reach the private repository byte for byte, a second run is silent, and a restore is identical', (t) => {
    const w = world(t);
    assert.equal(w.setup().status, 'saved');
    assert.equal(w.setup().status, 'unchanged');
    assert.equal(w.run().status, 'pushed');
    assert.deepEqual(w.remote(), ['demo/MEMORY.md', 'demo/a.md']);
    assert.equal(w.run().status, 'unchanged');
    assert.equal(w.status().last_success, new Date(NOW).toISOString());
    const back = w.at('back');
    assert.equal(B.restore(w.ctx, back, { home: w.root }).status, 'identical');
    assert.equal(fs.readFileSync(path.join(back, 'a.md'), 'utf8'), 'first\r\nline\n');
    assert.equal(B.restore(w.ctx, back, { home: w.root }).status, 'target-not-empty');
    w.put('a.md', 'newer');
    assert.deepEqual(B.restore(w.ctx, w.at('back2'), { home: w.root }).files, ['a.md']);
  });

  test('a removed note leaves the copy, but stays in its history; a folder may become a note', (t) => {
    const w = world(t, { 'MEMORY.md': 'x', 'topic/one.md': '1' });
    w.setup();
    w.run();
    cleanup(path.join(w.memory, 'topic'));
    w.put('topic', 'now a file');
    assert.equal(w.run().status, 'pushed');
    assert.deepEqual(w.remote(), ['demo/MEMORY.md', 'demo/topic']);
    assert.match(gitOrThrow(['log', '--name-only', '--format=', 'main'], { cwd: w.bare }), /topic\/one\.md/);
  });

  test('refuses a possible secret, names the file and never the value, and copies nothing', (t) => {
    const w = world(t);
    w.setup();
    for (const body of [`key ${FAKE_KEY}`, Buffer.from(`key ${FAKE_KEY}`, 'utf16le')]) {
      w.put('k.md', body);
      const r = w.run();
      assert.deepEqual([r.status, r.ok, r.files], ['possible-secret', false, ['k.md']]);
      assert.ok(!JSON.stringify(r).includes(FAKE_KEY));
    }
    assert.ok(!fs.existsSync(path.join(w.repo, 'demo')));
    assert.deepEqual(w.remote(), []);
    assert.ok(w.status().last_error && !w.status().last_success);
  });

  test('refuses when a file cannot be scanned', (t) => {
    const w = world(t);
    w.setup();
    fs.writeFileSync(path.join(w.memory, 'huge.bin'), Buffer.alloc(10 * 1024 * 1024 + 1));
    assert.equal(w.run().status, 'scan-failed');
    assert.deepEqual(w.remote(), []);
  });

  test('refuses a link among the notes', { skip: process.platform === 'win32' ? 'symlinks need elevation' : false }, (t) => {
    const w = world(t);
    w.setup();
    fs.writeFileSync(w.at('outside'), 'private');
    fs.symlinkSync(w.at('outside'), path.join(w.memory, 'link.md'));
    assert.equal(w.run().status, 'scan-failed');
  });

  test('a missing or empty source never removes the copy', (t) => {
    const w = world(t);
    w.setup();
    w.run();
    for (const f of fs.readdirSync(w.memory)) fs.unlinkSync(path.join(w.memory, f));
    assert.equal(w.run().status, 'source-empty');
    fs.rmdirSync(w.memory);
    assert.equal(w.run().status, 'source-missing');
    assert.deepEqual(w.remote(), ['demo/MEMORY.md', 'demo/a.md']);
    assert.ok(fs.existsSync(path.join(w.repo, 'demo', 'a.md')));
  });

  test('a public, internal or unreachable remote is never pushed to; the push happens once it is private', (t) => {
    const w = world(t);
    w.setup();
    for (const v of ['public', 'internal', null]) {
      assert.equal(w.run(v).status, 'not-pushed');
      assert.deepEqual(w.remote(), []);
    }
    assert.equal(w.run().status, 'pushed');
  });

  test('only one github.com push address is accepted', (t) => {
    const w = world(t);
    const url = (u) => { gitOrThrow(['config', 'remote.origin.url', u], { cwd: w.repo }); return B.pushSlug(w.repo); };
    assert.equal(url('https://github.com/o/r.git'), 'o/r');
    assert.equal(url('git@github.com:o/r.git'), 'o/r');
    for (const bad of ['https://gitlab.com/o/r.git', 'https://github.com.evil.example/o/r', 'https://evil.example/github.com/o/r', w.bare]) assert.equal(url(bad), null, bad);
    url('https://github.com/o/r');
    gitOrThrow(['config', 'remote.origin.pushurl', 'https://evil.example/o/r'], { cwd: w.repo });
    assert.equal(B.pushSlug(w.repo), null, 'the push address decides, not the fetch address');
  });

  test('the chosen account also fetches and pushes, and its token stays out of the configuration and the arguments', { skip: process.platform === 'win32' ? 'the stand-in gh is a shell script' : false }, (t) => {
    const w = world(t);
    const bin = w.at('bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\n[ "$4" = chosen ] && echo stand-in-token\n', { mode: 0o755 });
    const saved = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${saved}`;
    t.after(() => { process.env.PATH = saved; });
    // An alias runs inside the same Git call, so it sees exactly what a push would.
    gitOrThrow(['config', 'alias.ask', '!printf "protocol=https\\nhost=github.com\\n\\n" | git credential fill'], { cwd: w.repo });
    const asked = B.gitRemote(w.repo, ['ask'], 'chosen');
    assert.match(asked.out, /password=stand-in-token/);
    assert.doesNotMatch(fs.readFileSync(path.join(w.repo, '.git', 'config'), 'utf8'), /stand-in-token/);
    assert.doesNotMatch(B.gitRemote(w.repo, ['config', '--get-all', 'credential.https://github.com.helper'], 'chosen').out, /stand-in-token/);
    assert.equal(B.gitRemote(w.repo, ['ask'], 'unknown').ok, false, 'no token for that account: nothing is tried with another one');
  });

  test('work already staged in the backup repository, or a running backup, stops it', (t) => {
    const w = world(t);
    w.setup();
    fs.writeFileSync(path.join(w.repo, 'mine.txt'), 'x');
    gitOrThrow(['add', 'mine.txt'], { cwd: w.repo });
    assert.equal(w.run().status, 'repository-busy');
    gitOrThrow(['rm', '-q', '--cached', 'mine.txt'], { cwd: w.repo });
    const lock = path.join(w.repo, '.git', 'gsd-backup.lock');
    fs.writeFileSync(lock, '');
    assert.equal(w.run().status, 'busy');
    fs.unlinkSync(lock);
    assert.equal(w.run().status, 'pushed');
    assert.ok(fs.existsSync(path.join(w.repo, 'mine.txt')));
  });

  test('"none" and "local" are remembered, and never copy anything', (t) => {
    const w = world(t);
    assert.equal(B.readSetup(w.ctx, w.root), null);
    assert.equal(w.run().status, 'not-configured');
    for (const choice of ['none', 'local']) {
      assert.equal(B.configure(w.ctx, { choice }, { home: w.root, now: NOW }).ok, true);
      assert.equal(B.readSetup(w.ctx, w.root).backup.choice, choice);
      assert.equal(w.run().status, 'not-configured');
    }
    fs.writeFileSync(B.setupFile(w.ctx, w.root), '{');
    assert.throws(() => B.readSetup(w.ctx, w.root), /damaged/);
  });

  test('a backup the user already runs is kept: only its status is read, and GSD copies nothing', (t) => {
    const w = world(t);
    const status = w.at('status.json');
    const set = (input) => B.configure(w.ctx, { choice: 'existing', ...input }, { home: w.root, now: NOW });
    assert.equal(set({ statusFile: status }).ok, false, 'a status file that is not there');
    fs.writeFileSync(status, '{}');
    assert.equal(set({ statusFile: status }).status, 'saved');
    assert.equal(set({ statusFile: status }).status, 'unchanged');
    assert.equal(B.readSetup(w.ctx, w.root).backup.status_file, status);
    assert.equal(w.run().status, 'not-configured');
    assert.deepEqual(w.remote(), []);
    assert.equal(set({ choice: 'local', statusFile: status }).ok, false);
  });

  test('a bad destination is refused at setup', (t) => {
    const w = world(t);
    const bad = (input) => B.configure(w.ctx, { choice: 'private-repo', repo: w.repo, name: 'demo', ...input }, { home: w.root });
    fs.mkdirSync(path.join(w.repo, 'sub'));
    gitOrThrow(['init', '-q', w.project], { cwd: w.root });
    for (const input of [{ name: '../up' }, { name: '.git' }, { repo: w.at('absent') }, { repo: path.join(w.repo, 'sub') }, { repo: w.project }, { choice: 'cloud' }, { name: undefined }]) assert.equal(bad(input).ok, false, JSON.stringify(input));
    assert.ok(!fs.existsSync(B.setupFile(w.ctx, w.root)));
  });

  test('the archive is an exact copy and leaves the notes alone', (t) => {
    const w = world(t);
    const r = B.archive(w.ctx, { home: w.root, now: NOW });
    assert.equal(r.status, 'archived');
    assert.equal(fs.readFileSync(path.join(r.detail, 'a.md'), 'utf8'), 'first\r\nline\n');
    assert.deepEqual(fs.readdirSync(w.memory).sort(), ['MEMORY.md', 'a.md']);
    assert.equal(B.archive(w.ctx, { home: w.root, now: NOW }).status, 'target-not-empty');
  });
});
