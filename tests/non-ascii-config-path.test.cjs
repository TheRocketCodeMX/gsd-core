'use strict';

// #100 — on Windows, Node 22's native recursive `fs.cpSync` reads a UTF-8 path in the ANSI code page
// (nodejs/node#61878), so an install into a home such as `C:\Users\José` stopped half way with EIO.
// The faked-win32 tests make the native copy fail for a non-ASCII path the way the report shows; the
// last test uses the host's own Node, so the Windows CI lane runs it against the real native copy.

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { cleanup, createTempDir } = require('./helpers.cjs');
const { isolatedEnv } = require('./helpers/isolated-env.cjs');
const { runNode } = require('./helpers/process-seam.cjs');
const { INSTALL_TIMEOUT_MS } = require('./helpers/timeouts.cjs');
const { runWin32InstallerChild, readProbeJson } = require('./helpers/win32-install-probe.cjs');

const ROOT = path.join(__dirname, '..');
const HOME_PREFIX = 'gsd-José-';

// Child source: the native recursive copy refuses a non-ASCII path, as Node 22 does on Windows.
const NATIVE_CP_FAILS_ON_NON_ASCII = `
{
  const cpFs = require('node:fs');
  const realCp = cpFs.cpSync;
  cpFs.cpSync = (src, dest, opts) => {
    if (/[^\\x00-\\x7f]/.test(String(src) + String(dest))) {
      throw Object.assign(new Error("EIO, '" + dest + "'"), { code: 'EIO', errno: 5, syscall: 'cp' });
    }
    return realCp(src, dest, opts);
  };
}
`;

/** Relative path → contents of every file below `dir`. */
function readTree(dir) {
  const out = {};
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath ?? entry.path, entry.name);
    out[path.relative(dir, full).split(path.sep).join('/')] = fs.readFileSync(full, 'utf8');
  }
  return out;
}

function assertCorpusInstalled(configDir) {
  for (const [installed, source] of [
    [path.join(configDir, 'gsd-core', 'commands', 'gsd'), path.join(ROOT, 'commands', 'gsd')],
    [path.join(configDir, 'gsd-core', 'agents'), path.join(ROOT, 'agents')],
  ]) {
    assert.deepEqual(Object.keys(readTree(installed)).sort(), Object.keys(readTree(source)).sort(), installed);
  }
  assert.ok(fs.existsSync(path.join(configDir, 'skills', 'gsd-help', 'SKILL.md')), 'skills are installed');
}

describe('#100 install into a config path with non-ASCII characters', () => {
  test('a Windows install and reinstall complete when the native copy cannot handle the path', (t) => {
    const result = runWin32InstallerChild(t, `
      Object.defineProperty(process, 'platform', { value: 'win32' });
      const path = require('node:path');
      const { install } = require(path.join(process.env.PROBE_REPO, 'bin', 'install.js'));
      install(true, 'claude');
      const { configDir } = install(true, 'claude');
      process.stdout.write('\\nPROBE_JSON ' + JSON.stringify({ configDir }) + '\\n');
    `, { tmpPrefix: HOME_PREFIX, preamble: NATIVE_CP_FAILS_ON_NON_ASCII });
    assert.equal(result.exitCode, 0, result.stderr.slice(-1500));
    const { configDir } = readProbeJson(result);
    assert.match(configDir, /José/);
    assertCorpusInstalled(configDir);
  });

  test('the Windows copy keeps the cpSync defaults: overwrites, merges, copies links as links', (t) => {
    const root = createTempDir(HOME_PREFIX);
    t.after(() => cleanup(root));
    const src = path.join(root, 'src');
    const dest = path.join(root, 'dest');
    fs.mkdirSync(path.join(src, 'niño'), { recursive: true });
    fs.writeFileSync(path.join(src, 'a.md'), 'new');
    fs.writeFileSync(path.join(src, 'niño', 'b.md'), 'nested');
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(dest, 'a.md'), 'old');
    fs.writeFileSync(path.join(dest, 'user.md'), 'user');
    // Creating a symlink on Windows needs a privilege the runner may not have.
    const withLink = process.platform !== 'win32';
    if (withLink) fs.symlinkSync('a.md', path.join(src, 'link.md'));

    const { installFs } = require('../gsd-core/bin/lib/install-fs-adapter.cjs');
    const nativeCopy = t.mock.method(fs, 'cpSync', () => { throw new Error('native cpSync was used'); });
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { ...realPlatform, value: 'win32' });
    try {
      installFs().cpSync(src, dest, { recursive: true });
      assert.throws(() => installFs().cpSync(src, dest), /Recursive option not enabled/);
    } finally {
      Object.defineProperty(process, 'platform', realPlatform);
    }
    assert.equal(nativeCopy.mock.callCount(), 0);
    assert.equal(fs.readFileSync(path.join(dest, 'a.md'), 'utf8'), 'new');
    assert.equal(fs.readFileSync(path.join(dest, 'user.md'), 'utf8'), 'user');
    assert.equal(fs.readFileSync(path.join(dest, 'niño', 'b.md'), 'utf8'), 'nested');
    if (withLink) assert.equal(fs.readlinkSync(path.join(dest, 'link.md')), path.join(src, 'a.md'));
  });

  test('the shipped installer installs and reinstalls into a non-ASCII home on this host', (t) => {
    const home = createTempDir(HOME_PREFIX);
    t.after(() => cleanup(home));
    for (const run of ['install', 'reinstall']) {
      const result = runNode([path.join(ROOT, 'bin', 'install.js'), '--claude', '--global'], {
        cwd: home, env: isolatedEnv({ home }), timeoutMs: INSTALL_TIMEOUT_MS,
      });
      assert.equal(result.exitCode, 0, `${run}: ${result.stderr.slice(-1500)}`);
    }
    assertCorpusInstalled(path.join(home, '.claude'));
  });
});
