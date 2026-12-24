'use strict';

// #101 / #102 — a reinstall keeps what works and what the user chose: a hook command whose own node path runs
// here, an opt-in `.sh` hook the user removed, and no "local patches" for files nobody edited.

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { cleanup, createTempDir } = require('./helpers.cjs');
const { isolatedEnv } = require('./helpers/isolated-env.cjs');
const { runNode } = require('./helpers/process-seam.cjs');
const { INSTALL_TIMEOUT_MS } = require('./helpers/timeouts.cjs');
const { runWin32InstallerChild, readProbeJson } = require('./helpers/win32-install-probe.cjs');
const hooksSurface = require('../gsd-core/bin/lib/runtime-hooks-surface.cjs');

const INSTALLER = path.join(__dirname, '..', 'bin', 'install.js');
const NODE_NAME = process.platform === 'win32' ? 'node.exe' : 'node';
const OPT_IN_HOOKS = ['gsd-graphify-update.sh', 'gsd-phase-boundary.sh', 'gsd-session-state.sh', 'gsd-validate-commit.sh'];

const posix = (p) => p.split(path.sep).join('/');

function sandbox(t) {
  const home = createTempDir('gsd-reinstall-');
  t.after(() => cleanup(home));
  const configDir = path.join(home, '.claude');
  const settingsPath = path.join(configDir, 'settings.json');
  return {
    home,
    configDir,
    run(...args) {
      const result = runNode([INSTALLER, '--claude', '--global', ...args], {
        cwd: home, env: isolatedEnv({ home }), timeoutMs: INSTALL_TIMEOUT_MS,
      });
      assert.equal(result.exitCode, 0, result.stderr.slice(-1500));
      return result.stdout + result.stderr;
    },
    readSettings: () => JSON.parse(fs.readFileSync(settingsPath, 'utf8')),
    writeSettings: (settings) => fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2)),
  };
}

/** An executable file named like node, at a path no version manager owns. It is never run. */
function fakeNode(t) {
  const dir = createTempDir('gsd-node-');
  t.after(() => cleanup(dir));
  const file = path.join(dir, NODE_NAME);
  fs.writeFileSync(file, '#!/bin/sh\n');
  fs.chmodSync(file, 0o755);
  return posix(file);
}

function allHooks(settings) {
  return Object.values(settings.hooks).flat().flatMap((group) => group.hooks);
}

function hasHook(settings, file) {
  return allHooks(settings).some((hook) => hook.command.includes(file));
}

function removeHooks(settings, files) {
  for (const [event, groups] of Object.entries(settings.hooks)) {
    settings.hooks[event] = groups.filter((group) => !group.hooks.some((h) => files.some((f) => h.command.includes(f))));
  }
}

function rewriteOne(command, opts, extra = {}) {
  const settings = { hooks: { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command, ...extra }] }] } };
  hooksSurface.rewriteLegacyManagedNodeHookCommands(settings, hooksSurface.buildNodeRunnerChainToken(), opts);
  return settings.hooks.PreToolUse[0].hooks[0].command;
}

describe('#101 a working absolute node path survives a reinstall', () => {
  test('hook commands and statusLine are kept end to end', { skip: process.platform === 'win32' && 'covered by the faked-win32 case, which controls Git Bash' }, (t) => {
    const box = sandbox(t);
    box.run();
    const node = fakeNode(t);
    const hook = `"${node}" "${posix(box.configDir)}/hooks/gsd-read-guard.js"`;
    const status = `"${node}" "${posix(box.configDir)}/hooks/gsd-statusline.js"`;
    const settings = box.readSettings();
    allHooks(settings).find((h) => h.command.includes('gsd-read-guard.js')).command = hook;
    settings.statusLine = { type: 'command', command: status };
    box.writeSettings(settings);

    box.run();
    const after = box.readSettings();
    assert.equal(allHooks(after).find((h) => h.command.includes('gsd-read-guard.js')).command, hook);
    assert.equal(after.statusLine.command, status);

    box.run('--force-statusline');
    assert.notEqual(box.readSettings().statusLine.command, status, '--force-statusline still replaces it');
  });

  test('a node path that is missing, not executable, not node or not absolute is still re-projected (#3662)', (t) => {
    const script = '/home/u/.claude/hooks/gsd-read-guard.js';
    const node = fakeNode(t);
    const dir = path.posix.dirname(node);
    fs.writeFileSync(path.join(dir, 'other'), '#!/bin/sh\n', { mode: 0o755 });
    fs.mkdirSync(path.join(dir, 'd', NODE_NAME), { recursive: true });
    const runners = [`${dir}/gone/${NODE_NAME}`, `${dir}/other`, `${dir}/d/${NODE_NAME}`, NODE_NAME];
    if (process.platform !== 'win32') {
      fs.mkdirSync(path.join(dir, 'x'));
      fs.writeFileSync(path.join(dir, 'x', NODE_NAME), '', { mode: 0o644 });
      runners.push(`${dir}/x/${NODE_NAME}`);
    }
    const opts = { platform: 'linux', runtime: 'claude' };
    assert.equal(rewriteOne(`"${node}" "${script}"`, opts), `"${node}" "${script}"`, 'positive control');
    for (const runner of runners) {
      assert.match(rewriteOne(`"${runner}" "${script}"`, opts), /^"\$\(for n in /, runner);
    }
  });

  test('a version-pinned path that has a stable alias is still moved off the pin (#41)', (t) => {
    const root = posix(createTempDir('gsd-fnm-'));
    t.after(() => cleanup(root));
    const pinned = `${root}/node-versions/v22.1.0/installation/bin/node`;
    for (const file of [pinned, `${root}/aliases/default/bin/node`]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, '#!/bin/sh\n', { mode: 0o755 });
    }
    assert.match(
      rewriteOne(`"${pinned}" "/home/u/.claude/hooks/gsd-read-guard.js"`, { platform: 'linux', runtime: 'claude' }),
      /^"\$\(for n in /,
    );
  });

  test('on Windows it is kept only where Git Bash hosts the hook', (t) => {
    const node = fakeNode(t);
    const source = `
      Object.defineProperty(process, 'platform', { value: 'win32' });
      const fs = require('node:fs');
      const path = require('node:path');
      const { install, finishInstall } = require(path.join(process.env.PROBE_REPO, 'bin', 'install.js'));
      const run = () => {
        const r = install(true, 'claude');
        finishInstall(r.settingsPath, r.settings, r.statuslineCommand, true, 'claude', true, r.configDir);
        return r;
      };
      const { settingsPath, configDir } = run();
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      const hooks = Object.values(settings.hooks).flat().flatMap((g) => g.hooks);
      const direct = (file) => '"' + process.env.PROBE_NODE + '" "' + configDir + '/hooks/' + file + '"';
      const set = (file, command, shell) => {
        const hook = hooks.find((h) => h.command.includes(file));
        hook.command = command;
        if (shell) hook.shell = shell; else delete hook.shell;
      };
      set('gsd-read-guard.js', direct('gsd-read-guard.js'));
      set('gsd-prompt-guard.js', '& ' + direct('gsd-prompt-guard.js'));
      set('gsd-write-guard.js', direct('gsd-write-guard.js'), 'powershell');
      settings.statusLine = { type: 'command', command: direct('gsd-statusline.js') };
      fs.writeFileSync(settingsPath, JSON.stringify(settings));
      run();
      const after = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      const commands = Object.values(after.hooks).flat().flatMap((g) => g.hooks).map((h) => h.command);
      const kept = (command) => commands.includes(command);
      process.stdout.write('\\nPROBE_JSON ' + JSON.stringify({
        plain: kept(direct('gsd-read-guard.js')),
        callOperator: kept('& ' + direct('gsd-prompt-guard.js')),
        powershell: kept(direct('gsd-write-guard.js')),
        statusLine: after.statusLine.command === direct('gsd-statusline.js'),
      }) + '\\n');
    `;
    const probe = (bash) => {
      const result = runWin32InstallerChild(t, source, {
        env: { PROBE_NODE: node, GSD_BASH_PATH: bash, ProgramFiles: '', 'ProgramFiles(x86)': '', SystemDrive: '' },
      });
      assert.equal(result.exitCode, 0, result.stderr.slice(-1500));
      return readProbeJson(result);
    };
    // An existing file stands in for bash.exe: only its presence is read.
    // The `& ` form and shell "powershell" stay converted: PowerShell turns a blocking guard's exit 2 into 1.
    assert.deepEqual(probe(node), { plain: true, callOperator: false, powershell: false, statusLine: true });
    // A real Windows machine with Git installed cannot be made to look like one without it, so that half runs elsewhere.
    if (process.platform !== 'win32') {
      assert.deepEqual(probe(''), { plain: false, callOperator: false, powershell: false, statusLine: false });
    }
  });
});

describe('#102 a removed opt-in .sh hook stays removed', () => {
  test('a reinstall leaves removed hooks out, says so, and keeps the others', (t) => {
    const box = sandbox(t);
    box.run();
    assert.ok(OPT_IN_HOOKS.every((file) => hasHook(box.readSettings(), file)), 'a fresh install registers all four');
    const settings = box.readSettings();
    const removed = ['gsd-graphify-update.sh', 'gsd-phase-boundary.sh'];
    removeHooks(settings, [...removed, 'gsd-write-guard.js']);
    box.writeSettings(settings);

    for (const run of ['first', 'second']) {
      const output = box.run();
      const after = box.readSettings();
      for (const file of OPT_IN_HOOKS) {
        assert.equal(hasHook(after, file), !removed.includes(file), `${run} reinstall: ${file}`);
      }
      for (const file of removed) assert.ok(output.includes(`Left ${file} out`), `${run} reinstall reports ${file}`);
      assert.ok(hasHook(after, 'gsd-write-guard.js'), 'a guard that is not opt-in is restored');
    }

    box.run('--uninstall');
    box.run();
    assert.ok(OPT_IN_HOOKS.every((file) => hasHook(box.readSettings(), file)), 'uninstall + install restores them');
  });

  test('a settings file with no GSD hook left is a reset, not a choice: all hooks come back', (t) => {
    const box = sandbox(t);
    box.run();
    box.writeSettings({});
    box.run();
    assert.ok(OPT_IN_HOOKS.every((file) => hasHook(box.readSettings(), file)));
  });
});

describe('#102 no false local patches after an interrupted install', () => {
  const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

  /** Make the manifest describe an older release: every hash differs from what is on disk. */
  function ageManifest(box) {
    const file = path.join(box.configDir, 'gsd-file-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const key of Object.keys(manifest.files)) manifest.files[key] = sha(`older ${key}`);
    manifest.version = '2.0.0';
    fs.writeFileSync(file, JSON.stringify(manifest));
  }
  const patches = (box) => path.join(box.configDir, 'gsd-local-patches');

  test('files that already hold the incoming version are not reported', (t) => {
    const box = sandbox(t);
    box.run();
    ageManifest(box);
    const output = box.run();
    assert.doesNotMatch(output, /Local patches detected/);
    assert.doesNotMatch(output, /gsd-core\/workflows\/help\.md/, 'not even mentioned while the install runs');
    assert.equal(fs.existsSync(patches(box)), false);
  });

  test('a real edit is still backed up, and a retry keeps the first attempt\'s backup', (t) => {
    const box = sandbox(t);
    box.run();
    ageManifest(box);
    // The interrupted run replaces the first two: one copied as is, one generated at install time.
    const edited = ['gsd-core/workflows/help.md', 'skills/gsd-help/SKILL.md', 'gsd-core/workflows/stats.md'];
    const shipped = edited.map((rel) => fs.readFileSync(path.join(box.configDir, rel), 'utf8'));
    edited.forEach((rel, i) => fs.writeFileSync(path.join(box.configDir, rel), `${shipped[i]}\nmy edit ${i}\n`));
    const agedManifest = fs.readFileSync(path.join(box.configDir, 'gsd-file-manifest.json'));

    const readMeta = () => JSON.parse(fs.readFileSync(path.join(patches(box), 'backup-meta.json'), 'utf8'));
    assert.match(box.run(), /Local patches detected/);
    assert.deepEqual(readMeta().files.sort(), [...edited].sort());

    // The first attempt stopped before replacing the last edited file: old manifest, that edit still in place.
    fs.writeFileSync(path.join(box.configDir, 'gsd-file-manifest.json'), agedManifest);
    fs.writeFileSync(path.join(box.configDir, edited[2]), `${shipped[2]}\nmy edit 2\n`);
    box.run();
    assert.deepEqual(readMeta().files.sort(), [...edited].sort(), 'edits the first attempt replaced are still listed');
    edited.forEach((rel, i) => {
      assert.equal(fs.readFileSync(path.join(patches(box), rel), 'utf8'), `${shipped[i]}\nmy edit ${i}\n`, rel);
    });
  });
});
