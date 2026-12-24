'use strict';
// #158: a project is retired on purpose and in order, and GSD itself never deletes anything.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', 'gsd-core', ...p), 'utf8');
const DOC = read('references', 'retiring-a-project.md');
const before = (a, b) => { const [i, j] = [DOC.indexOf(a), DOC.indexOf(b)]; assert.ok(i !== -1 && j !== -1 && i < j, `"${a}" comes before "${b}"`); };

test('GSD deletes nothing, and one yes is not a yes to the next step', () => {
  assert.match(DOC, /\*\*GSD deletes nothing\.\*\*/);
  assert.match(DOC, /A "yes" to the plan is not a "yes" to a deletion/);
  const wf = read('workflows', 'infrastructure-strategy.md');
  assert.match(wf, /never deletes, stops or changes a system itself, and `--auto` does not answer for the user/);
  assert.ok(wf.indexOf('--retire') < wf.indexOf('ask Update / View / Skip'), 'the mode is chosen before the strategy steps');
});

test('the question comes before the plan, and the order leaves no door open', () => {
  before('## 1. Should it end?', '## 3. The order');
  before('**Restore the copy once**', '7. **Delete:**');
  before('**every deployment that points to it**', '4. **Turn it off without deleting,**');
  before('5. **Remove the internet names, before giving back any address.**', '7. **Delete:**');
  before('6. **Block the keys:**', '7. **Delete:**');
});

test('the record holds no keys, and other strategies lead here', () => {
  assert.match(DOC, /\*\*never keys\*\*/);
  for (const f of [['references', 'strategy-flow.md'], ['workflows', 'audit-milestone', 'steps', 'strategy-review.md']]) assert.match(read(...f), /--retire/, f.join('/'));
  assert.match(read('references', 'access-rules.md'), /retiring-a-project\.md/);
});
