'use strict';
// #157: background work and real time have one reference, and whoever decides, plans, tests and reviews receives it.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', 'gsd-core', ...p), 'utf8');
const DOC = read('references', 'async-and-realtime.md');

test('it starts from four questions, and every rung has a reason to move on', () => {
  assert.match(DOC, /## Four questions before any pattern/);
  for (const rung of ['In the request', 'A schedule', 'A queue in the database you already have', 'A queue service', 'Events', 'A workflow engine']) assert.ok(DOC.includes(`**${rung}**`), rung);
});

test('polling is judged by its reason: unexplained is a finding, a countdown is not', () => {
  assert.match(DOC, /unexplained polling is/);
  assert.match(DOC, /\*\*Not a finding:\*\* a countdown/);
});

test('every job is safe to run twice, ends its retries, and shows its failures to an owner', () => {
  for (const re of [/Safe to run twice/, /Retries that end/, /with an owner/, /age of the oldest waiting job/, /The outbox/]) assert.match(DOC, re);
});

test('architecture, infrastructure, tests, the plan check and the reviewer point to it', () => {
  for (const f of [['workflows', 'recommend-architecture.md'], ['references', 'architecture-decision.md'], ['references', 'infrastructure-strategy.md'], ['references', 'test-strategy.md'], ['references', 'plan-checker-strategy-compliance.md'], ['references', 'code-review-contract-conformance.md']]) assert.match(read(...f), /async-and-realtime\.md/, f.join('/'));
});

test('the parts other references own are linked, not repeated', () => {
  for (const f of ['fe-be-seam.md', 'frontend-architecture.md', 'application-telemetry.md', 'architecture-decision.md', 'edge-probe.md']) { assert.ok(DOC.includes(f), f); assert.ok(fs.existsSync(path.join(__dirname, '..', 'gsd-core', 'references', f)), f); }
});

test('coupling is measured, and the access check is part of the architecture', () => {
  const doc = read('references', 'architecture-decision.md');
  assert.match(doc, /Measure coupling, do not feel it/);
  assert.match(doc, /The access check is part of the architecture/);
});
