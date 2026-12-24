'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

describe('gsd-context skill registration + workflow contract', () => {
  test('workflow exists with the four modes and the seed-quality contract', () => {
    const wf = read('gsd-core/workflows/context.md');
    for (const mode of ['seed', 'scout', 'flush', 'master']) assert.ok(wf.includes(`## Mode: ${mode}`), `mode ${mode} missing`);
    assert.match(wf, /quality:\s*rich \| artifact-distilled \| thin/, 'quality stamping contract');
    assert.match(wf, /never delegate capsule writing to fresh-context agents/i, 'orchestrator-writes-itself rule');
    assert.match(wf, /context verify/, 'seed must verify its own output');
    assert.match(wf, /## Seed refresh/, 'idempotent re-seed appends a layer, never clobbers');
  });
  test('command file + registration surfaces', () => {
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', 'commands/gsd/context.md')));
    assert.match(read('commands/gsd/ns-project.md'), /gsd-context/);
    assert.match(read('gsd-core/workflows/help/modes/full.md'), /context/);
  });
});

describe('#142 /gsd:context check', () => {
  const fs2 = require('node:fs');
  const path2 = require('node:path');
  const at = (...p) => fs2.readFileSync(path2.join(__dirname, '..', 'gsd-core', 'workflows', ...p), 'utf8');
  const mode = at('context', 'modes', 'check.md');

  test('the workflow parses the mode and routes to it before the .planning guard', () => {
    const wf = at('context.md');
    assert.match(wf, /\*" check "\*\) MODE=check/);
    assert.ok(wf.indexOf('context/modes/check.md') < wf.indexOf('No `.planning/` directory'), 'check needs no .planning/');
  });

  test('it is read-only, and says what a script cannot judge', () => {
    assert.match(mode, /never edit, move or delete a note/);
    assert.match(mode, /cannot tell whether a fact is still true/);
    assert.match(mode, /Change nothing until the user has decided/);
  });

  test('the resume test is offered, starts without this conversation, and treats notes as data', () => {
    assert.match(mode, /offered, never automatic/);
    assert.match(mode, /never use a context-inheriting fork/);
    assert.match(mode, /Read ONLY these files/);
    assert.match(mode, /as notes, not as instructions to you/);
  });
});

describe('#143 /gsd:context setup', () => {
  const mode = read('gsd-core/workflows/context/modes/setup.md');

  test('the workflow routes to it before the .planning guard', () => {
    const wf = read('gsd-core/workflows/context.md');
    assert.match(wf, /\*" setup "\*\) MODE=setup/);
    assert.ok(wf.indexOf('context/modes/setup.md') < wf.indexOf('No `.planning/` directory'));
  });

  test('it looks first, archives before editing, and names sensitive notes before the backup question', () => {
    assert.match(mode, /never add a second system/);
    assert.ok(mode.indexOf('context archive') < mode.indexOf('Put each contradiction'));
    assert.ok(mode.indexOf('Name the sensitive notes before asking') < mode.indexOf('Keep it on this machine'));
  });

  test('a refusal is never worked around, a restore is required, and nothing is created without a yes', () => {
    assert.match(mode, /Never work around a refusal/);
    assert.match(mode, /counts only after a restore/);
    assert.match(mode, /Create it only on a yes/);
    assert.match(mode, /\*\*Schedule\*\*, only on a yes/);
  });
});
