'use strict';
// #155: what really happens between a change and the main branch, read from recorded shapes. No network here.

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const { analyse, gateState } = require(path.join(ROOT, 'gsd-core', 'bin', 'lib', 'ci-health.cjs'));
const read = (...p) => fs.readFileSync(path.join(ROOT, 'gsd-core', ...p), 'utf8');

const at = (min) => new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString();
const check = (name, start, end, conclusion) => ({ name, startedAt: at(start), completedAt: end === null ? null : at(end), conclusion: conclusion ?? null });
const pr = (merged, ...checks) => ({ number: 1, createdAt: at(0), mergedAt: at(merged), checks });
const base = (over) => ({ repository: 'o/r', pulls: [], runs: [], jobs: [], sampledChanges: 0, mainRuns: [], ...over });
const says = (over) => analyse(base(over)).reading.join('\n');

describe('#155 ci-health', () => {
  test('the gate is judged at the moment of the merge, not afterwards', () => {
    assert.equal(gateState(pr(10, check('t', 1, 5, 'SUCCESS'))).state, 'green');
    assert.deepEqual(gateState(pr(10, check('t', 1, 12, 'SUCCESS'))), { state: 'still_running', checks: ['t'] });
    assert.deepEqual(gateState(pr(10, check('t', 1, 5, 'FAILURE'), check('u', 1, 5, 'SUCCESS'))), { state: 'red', checks: ['t'] });
    assert.equal(gateState(pr(10, check('t', 1, 12, 'FAILURE'))).state, 'still_running', 'it turned red after the merge');
    assert.equal(gateState(pr(10, check('late', 11, 12, 'FAILURE'))).state, 'no_checks', 'a check that started later was not part of the decision');
    assert.equal(gateState(pr(10)).state, 'no_checks');
  });

  test('a rerun replaces the earlier result of the same check; skipped and cancelled are not red', () => {
    assert.equal(gateState(pr(10, check('t', 1, 3, 'FAILURE'), check('t', 4, 8, 'SUCCESS'))).state, 'green');
    assert.equal(gateState(pr(10, check('t', 1, 3, 'SKIPPED'), check('u', 1, 3, 'CANCELLED'))).state, 'green');
  });

  test('no gate: it names the checks, and says that more tests will not help', () => {
    const pulls = [...Array(8).fill(pr(30, check('t', 1, 5, 'SUCCESS'))), pr(30, check('unit', 1, 40)), pr(30, check('unit', 1, 5, 'FAILURE'))];
    const r = analyse(base({ pulls }));
    assert.deepEqual([r.gate.green, r.gate.still_running, r.gate.red], [8, 1, 1]);
    assert.deepEqual(r.gate.unfinished_or_red, [{ check: 'unit', times: 2 }]);
    assert.match(r.reading.join('\n'), /No gate: 2 of 10.*"unit" \(2\)/);
    assert.doesNotMatch(says({ pulls: Array(10).fill(pr(30, check('t', 1, 5, 'SUCCESS'))) }), /No gate/);
  });

  test('a red streak is counted per workflow', () => {
    const run = (name, conclusion) => ({ name, conclusion });
    const mixed = [run('CI', 'failure'), run('Deploy', 'success'), run('CI', 'failure'), run('CI', 'failure'), run('CI', 'success')];
    assert.deepEqual(analyse(base({ mainRuns: mixed })).main, { runs: 5, red: 3, longest_red_streak: 3, workflow: 'CI' });
    assert.match(says({ mainRuns: mixed }), /"CI" was red on the main branch 3 times in a row/);
    assert.doesNotMatch(says({ mainRuns: [run('A', 'failure'), run('B', 'failure'), run('C', 'failure')] }), /in a row/);
  });

  test('minutes: every job rounds up, the biggest step is named, repeats are counted', () => {
    const job = (sec, name) => ({ run: 1, seconds: sec, steps: [{ name, seconds: sec }] });
    const r = analyse(base({ sampledChanges: 2, jobs: [job(10, 'lint'), job(10, 'lint'), job(601, 'build')], runs: [1, 2, 3, 4].map((id) => ({ id, name: 'CI', branch: id < 4 ? 'a' : 'b', commit: String(id) })) }));
    assert.deepEqual([r.minutes.billed, r.minutes.per_change, r.repeats], [13, 6.5, { runs: 4, repeated: 2, percent: 50 }]);
    assert.equal(r.minutes.steps[0].name, 'build');
    assert.match(r.reading.join('\n'), /"build"/);
    assert.match(says({ sampledChanges: 1, jobs: Array(10).fill(job(10, 'x')) }), /billed minutes are rounding/);
  });

  test('an empty history gives no reading and no invented number; what is not measured is said', () => {
    const r = analyse(base({}));
    assert.deepEqual(r.reading, []);
    assert.deepEqual([r.gate.median_life_minutes, r.repeats.percent, r.minutes.per_change], [null, null, null]);
    assert.ok(r.not_measured.some((s) => /required/.test(s)));
  });
});

describe('#155 the rules', () => {
  test('tests: look before adding, never the full product, an end date, proof before removing', () => {
    const doc = read('references', 'test-strategy.md');
    for (const re of [/Look before you add/, /Never multiply the inputs/, /Characterisation tests have an end date/, /Two tests that catch the same faults are one test/, /Having tests is not having a gate/, /When in doubt, everything/]) assert.match(doc, re);
    assert.match(read('references', 'ai-test-quality.md'), /## A0\. Is there already a test for this\?/);
  });

  test('ci/cd: the allowance is money, a draft fails the required check, and the budget has several recipients', () => {
    const doc = read('references', 'cicd-strategy.md');
    assert.match(doc, /an amount of money, not minutes/);
    assert.match(doc, /required check must fail on a draft/);
    assert.match(doc, /Alerts to several people/);
    assert.doesNotMatch(doc, /<ref>, cancel-in-progress: true/, 'a run cancelled on main is a change nobody verified');
    assert.match(doc, /a job on the main branch must save the shared cache/);
  });

  test('a symptom leads back to a strategy, confirmed by a second fact, and what is right is said', () => {
    assert.match(read('workflows', 'cicd-strategy.md'), /--diagnose.*symptom-to-cause\.md/);
    const doc = read('references', 'symptom-to-cause.md');
    for (const re of [/Confirm the cause with a second fact/, /what is already right/, /\*\*Architecture\*\* \(module boundaries\)/]) assert.match(doc, re);
  });
});
