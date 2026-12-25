'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { createTempDir, cleanup } = require('./helpers.cjs');
const { QUICK_SPAWN_TIMEOUT_MS } = require('./helpers/timeouts.cjs');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'lint-fix-has-regression-tests.cjs');
const BACKMERGE = 'chore/backmerge-main-to-next-abc1234';

/** `main` holds a fix that `next` does not have by that commit; the branch merges it, and may add a fix of its own. */
function runGate(headRef, ownFix) {
  const root = createTempDir('gsd-169-fix-gate-');
  try {
    const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe', timeout: QUICK_SPAWN_TIMEOUT_MS });
    const commit = (msg) => git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', msg);
    git('init', '-q', '-b', 'work');
    commit('start');
    git('update-ref', 'refs/remotes/origin/next', 'HEAD');
    commit('fix(#1): copied from next');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    if (ownFix) commit('fix(#2): new here, no test');
    const event = path.join(root, 'event.json');
    fs.writeFileSync(event, JSON.stringify({ pull_request: { head: { repo: { full_name: 'o/r' } } } }));
    const env = { ...process.env, GITHUB_HEAD_REF: headRef, GITHUB_BASE_REF: 'next', GITHUB_REPOSITORY: 'o/r', GITHUB_EVENT_PATH: event };
    delete env.GSD_SKIP_REGRESSION_TEST_GATE;
    delete env.GSD_REGRESSION_GATE_BASE;
    return spawnSync(process.execPath, [SCRIPT], { cwd: root, env, encoding: 'utf8', timeout: QUICK_SPAWN_TIMEOUT_MS });
  } finally {
    cleanup(root);
  }
}

describe('#169: the fix-needs-a-test gate on a release back-merge', () => {
  test('a fix that came through main passes', () => assert.equal(runGate(BACKMERGE, false).status, 0));
  test('a fix written on the back-merge branch itself still fails', () => {
    const r = runGate(BACKMERGE, true);
    assert.equal(r.status, 1);
    assert.match(r.stderr + r.stdout, /1 fix\/feat commit/);
  });
  test('any other branch still fails', () => assert.equal(runGate('fix/1-thing', false).status, 1));
});
