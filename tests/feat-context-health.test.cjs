'use strict';
// #142: `gsd-tools context health` finds structure, expiry and safety problems in an agent's memory, and never writes.

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cleanup } = require('./helpers.cjs');
const { isolatedEnv } = require('./helpers/isolated-env.cjs');
const { runNode } = require('./helpers/process-seam.cjs');
const { stubProjectContext } = require('./helpers/project-context-stub.cjs');

const LIB = path.join(__dirname, '..', 'gsd-core', 'bin', 'lib');
const { contextHealth, renderHealth, resolveMemoryDir } = require(path.join(LIB, 'context-health.cjs'));
const TOOLS = path.join(__dirname, '..', 'gsd-core', 'bin', 'gsd-tools.cjs');
const NOW = Date.parse('2026-03-01T12:00:00Z');
// Built from parts so no scanner takes this file for a leak.
const FAKE_KEY = ['sk', 'a1B2'.repeat(6)].join('-');

function memory(t, notes, index) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-health-'));
  t.after(() => cleanup(root));
  const dir = path.join(root, 'memory');
  fs.mkdirSync(dir);
  for (const [name, body] of Object.entries(notes)) fs.writeFileSync(path.join(dir, name), body);
  if (index !== null) fs.writeFileSync(path.join(dir, 'MEMORY.md'), index ?? Object.keys(notes).map((n) => `- [${n}](${n})`).join('\n'));
  const check = (opts = {}) => contextHealth(stubProjectContext(root), { memoryDir: dir, home: root, now: NOW, ...opts });
  return { root, dir, check, kinds: () => check().findings.map((f) => f.kind).sort() };
}
const note = (name, body) => `---\nname: ${name}\ndescription: d\n---\n${body}\n`;
const tree = (dir) => fs.readdirSync(dir).sort().map((n) => [n, crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, n))).digest('hex')]);

describe('#142 context health', () => {
  test('a clean memory is ok, says what it cannot judge, and is left byte-identical', (t) => {
    const m = memory(t, { 'rule-one.md': note('rule-one', 'Always do X. See [[current-state]].'), 'current-state.md': note('current-state', 'Checked 2026-02-27.') });
    const before = tree(m.dir);
    const r = m.check();
    assert.equal(r.status, 'ok');
    assert.deepEqual(r.findings, []);
    assert.match(renderHealth(r), /no problems found/);
    assert.match(renderHealth(r), /Not judged: whether the facts are still true/);
    assert.deepEqual(tree(m.dir), before);
  });

  test('every planted structural problem is found', (t) => {
    const m = memory(t, {
      'a.md': note('a', 'See [[ghost]].'), 'orphan.md': note('orphan', 'x'), 'big.md': note('big', 'y'.repeat(9000)),
    }, '- [a](a.md)\n- [big](big.md)\n- [gone](gone.md)\n');
    assert.deepEqual(m.kinds(), ['broken-link', 'index-points-to-nothing', 'not-in-index', 'too-long']);
    assert.equal(m.check().status, 'fix-now');
  });

  test('a missing or overlong index is a fix-now', (t) => {
    assert.deepEqual(memory(t, { 'a.md': note('a', 'x') }, null).kinds(), ['no-index']);
    const lines = (n) => memory(t, { 'a.md': note('a', 'x') }, ['- [a](a.md)', ...Array(n - 1).fill('- x')].join('\n')).kinds();
    assert.deepEqual(lines(200), []);
    assert.deepEqual(lines(201), ['index-too-long']);
  });

  test('expiry: dead paths, temporary folders, and old or undated state notes; rules are never asked for a date', (t) => {
    const m = memory(t, {
      'paths.md': note('paths', 'Real: ~/here.txt and dead: ~/gone/x.txt and glob ~/any-* and /tmp/work/x and https://a.b/home/u/x'),
      'current-state.md': note('current-state', 'As of 2025-12-01.'), 'handoff.md': note('handoff', 'Next: ship.'), 'how-to-test.md': note('how-to-test', 'Run it twice.'),
    });
    fs.writeFileSync(path.join(m.root, 'here.txt'), '');
    const found = m.check().findings;
    assert.deepEqual(found.map((f) => `${f.kind}:${f.file}`).sort(), ['missing-path:paths.md', 'old-state:current-state.md', 'temporary-path:paths.md', 'undated-state:handoff.md']);
    assert.match(found.find((f) => f.kind === 'missing-path').detail, /gone\/x\.txt/);
    const at = (days) => memory(t, { 'current-state.md': note('current-state', new Date(NOW - days * 864e5).toISOString().slice(0, 10)) }).kinds();
    assert.deepEqual(at(59), []);
    assert.deepEqual(at(62), ['old-state']);
  });

  test('a possible secret is reported by place, and its value never appears in any output', (t) => {
    const m = memory(t, { 'k.md': note('k', `line\nthe key is ${FAKE_KEY}`) });
    const r = m.check();
    const f = r.findings.find((x) => x.kind === 'possible-secret');
    assert.deepEqual([f.grade, f.file, f.line], ['fix-now', 'k.md', 6]);
    assert.ok(!JSON.stringify(r).includes(FAKE_KEY) && !renderHealth(r).includes(FAKE_KEY));
    const pem = ['-----BEGIN', 'RSA', 'PRIVATE', 'KEY-----'].join(' ');
    assert.deepEqual(memory(t, { 'k.md': note('k', pem) }).kinds(), ['possible-secret']);
    assert.deepEqual(memory(t, { 'k.md': 'no frontmatter, CRLF\r\n[[ghost]]\r\n' }).check().findings.map((x) => [x.kind, x.line]), [['broken-link', 2]]);
  });

  test('personal or internal data is a notice, once per note, without echoing it', (t) => {
    const m = memory(t, { 'p.md': note('p', 'mail a.person@example.com\nhost 10.1.2.3') });
    const r = m.check();
    assert.deepEqual(r.findings.map((f) => [f.kind, f.grade]), [['personal-or-internal-data', 'worth-a-look']]);
    assert.ok(!JSON.stringify(r).includes('a.person@example.com'));
  });

  test('the report shows at most ten findings, the serious ones first', (t) => {
    const notes = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`n${i}.md`, note(`n${i}`, '[[ghost]]')]));
    notes['z-key.md'] = note('z-key', FAKE_KEY);
    const lines = renderHealth(memory(t, notes).check()).split('\n');
    assert.match(lines[1], /^FIX NOW +z-key\.md/);
    assert.equal(lines.filter((l) => /^(FIX NOW|worth a look)/.test(l)).length, 10);
    assert.ok(lines.some((l) => /and 5 more/.test(l)));
  });

  test('no folder is "no notes"; a folder that cannot be read is never called healthy', (t) => {
    const m = memory(t, {}, null);
    assert.equal(m.check().status, 'no-notes');
    assert.equal(m.check({ memoryDir: path.join(m.root, 'absent') }).status, 'no-notes');
    fs.writeFileSync(path.join(m.root, 'file'), '');
    const r = m.check({ memoryDir: path.join(m.root, 'file') });
    assert.equal(r.status, 'unreadable');
    assert.match(renderHealth(r), /nothing was checked/);
  });

  test('the backup status is checked when one is configured', (t) => {
    const m = memory(t, { 'a.md': note('a', 'x') });
    fs.mkdirSync(path.join(m.root, '.planning'));
    fs.writeFileSync(path.join(m.root, '.planning', 'config.json'), JSON.stringify({ context_lifecycle: { backup_status_file: 's.json' } }));
    const at = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
    const with_ = (s) => { fs.writeFileSync(path.join(m.root, 's.json'), typeof s === 'string' ? s : JSON.stringify(s)); return m.kinds(); };
    assert.deepEqual(m.kinds(), ['backup-missing']);
    assert.deepEqual(with_('not json'), ['backup-missing']);
    assert.deepEqual(with_({ last_success: at(1) }), []);
    assert.deepEqual(with_({ last_success: at(30) }), ['backup-overdue']);
    assert.deepEqual(with_({ last_success: at(3), last_error: at(1) }), ['backup-failed']);
  });

  test('the memory folder: a configured one wins, a relative one is ignored, else Claude Code\'s default', (t) => {
    const m = memory(t, {});
    const settings = (v) => { fs.mkdirSync(path.join(m.root, '.claude'), { recursive: true }); fs.writeFileSync(path.join(m.root, '.claude', 'settings.local.json'), JSON.stringify({ autoMemoryDirectory: v })); };
    const saved = process.env.CLAUDE_CONFIG_DIR;
    delete process.env.CLAUDE_CONFIG_DIR;
    t.after(() => { if (saved !== undefined) process.env.CLAUDE_CONFIG_DIR = saved; });
    assert.equal(resolveMemoryDir('/work/my.app', '/h'), path.join('/h', '.claude', 'projects', '-work-my-app', 'memory'));
    settings('~/notes');
    assert.equal(resolveMemoryDir(m.root, m.root), path.join(m.root, 'notes'));
    settings('notes');
    assert.match(resolveMemoryDir(m.root, m.root), /projects/);
  });

  test('the CLI prints the report, --json gives every finding, and a missing value is a usage error', (t) => {
    const m = memory(t, { 'a.md': note('a', '[[ghost]]') });
    const run = (...args) => runNode([TOOLS, 'context', 'health', ...args], { cwd: m.root, env: isolatedEnv({ home: m.root }) });
    assert.match(run('--memory-dir', m.dir).stdout, /^1 notes, 1 finding\(s\)\.\nworth a look/);
    assert.equal(JSON.parse(run('--memory-dir', m.dir, '--json').stdout).status, 'worth-a-look');
    assert.notEqual(run('--memory-dir').exitCode, 0);
  });
});
