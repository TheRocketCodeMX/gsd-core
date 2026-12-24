'use strict';
// #150: strategies reach existing repositories. What is already decided is found where it is, and is never touched.

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cleanup } = require('./helpers.cjs');
const { gitOrThrow } = require('./helpers/git-fixture.cjs');
const { isolatedEnv } = require('./helpers/isolated-env.cjs');
const { runNode } = require('./helpers/process-seam.cjs');
const { stubProjectContext } = require('./helpers/project-context-stub.cjs');

const ROOT = path.join(__dirname, '..');
const LIB = path.join(ROOT, 'gsd-core', 'bin', 'lib');
const S = require(path.join(LIB, 'strategy-sources.cjs'));
const { resolveRequiredSources } = require(path.join(LIB, 'grounding.cjs'));
const TOOLS = path.join(ROOT, 'gsd-core', 'bin', 'gsd-tools.cjs');
/** The documentation folder of the temporary repositories. */
const D = 'docs';
const read = (...p) => fs.readFileSync(path.join(ROOT, 'gsd-core', ...p), 'utf8');

function repo(t, files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-sources-')));
  t.after(() => cleanup(root));
  gitOrThrow(['init', '-q', '-b', 'main'], { cwd: root });
  for (const [name, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), body); }
  return { root, ctx: stubProjectContext(root) };
}

describe('#150 strategy sources', () => {
  test('a decision log in a package folder is found; indexes, vendored, tool and translated copies are not counted', (t) => {
    const { ctx } = repo(t, {
      'api/src/main.ts': 'x', [`api/${D}/adr/0001-a.md`]: 'x', [`api/${D}/adr/0002-b.md`]: 'x', [`api/${D}/adr/README.md`]: 'x',
      [`${D}/decisions/one.md`]: 'x', [`web/node_modules/p/${D}/adr/9.md`]: 'x', '.claude/adr/1.md': 'x', [`${D}/ja-JP/ARCHITECTURE.md`]: 'x',
      [`${D}/ARCHITECTURE.md`]: 'x', 'openspec/specs/pay/spec.md': 'x', 'CLAUDE.md': 'x', '.planning/adr/0001-x.md': 'x',
    });
    const s = S.findSources(ctx);
    assert.deepEqual(s.decision_logs, [{ dir: `api/${D}/adr`, count: 2, newest: `api/${D}/adr/0002-b.md` }, { dir: `${D}/decisions`, count: 1, newest: `${D}/decisions/one.md` }]);
    assert.deepEqual(s.documents, [`${D}/ARCHITECTURE.md`, 'openspec/specs/pay/spec.md']);
    assert.deepEqual(s.rules, ['CLAUDE.md']);
    assert.deepEqual([s.standalone, s.has_code, s.truncated], [true, true, false]);
  });

  test('ignored files are not listed, and a repository with only documents has no code', (t) => {
    const { ctx } = repo(t, { '.gitignore': 'secret/\n', 'secret/adr/1.md': 'x', 'README.md': 'x' });
    const s = S.findSources(ctx);
    assert.deepEqual([s.has_code, s.decision_logs], [false, []]);
  });

  test('without PROJECT.md, or without a Strategy Plan, grounding requires the strategy files that exist', (t) => {
    const { root, ctx } = repo(t, { 'a.ts': 'x', '.planning/TEST-STRATEGY.md': 'x', '.planning/adr/0001-x.md': 'x' });
    const ids = () => resolveRequiredSources(ctx).required.map((r) => r.id).sort();
    assert.deepEqual(ids(), ['recommend-architecture', 'testing-strategy']);
    fs.writeFileSync(path.join(root, '.planning', 'PROJECT.md'), '# P\n');
    assert.deepEqual(ids(), ['recommend-architecture', 'testing-strategy']);
    fs.writeFileSync(path.join(root, '.planning', 'PROJECT.md'), '# P\n\n## Strategy Plan\n\n| Step | Status |\n|---|---|\n| testing-strategy | done |\n');
    assert.deepEqual(ids(), ['testing-strategy'], 'with a plan, the plan decides, as before');
  });

  test('an existing log is not a required citation: its format is the team\'s own', (t) => {
    const { ctx } = repo(t, { 'a.ts': 'x', [`${D}/adr/0001-x.md`]: 'x' });
    assert.deepEqual(resolveRequiredSources(ctx).required, []);
  });

  test('exposure: only a public repository warns, an ignored folder is not asked about, no answer is "unknown"', (t) => {
    const { root, ctx } = repo(t, { 'a.ts': 'x' });
    const at = (visibility) => S.planningExposure(ctx, () => ({ visibility }));
    assert.deepEqual(at('public'), { warn: true, ignored: false, visibility: 'public' });
    assert.equal(at('private').warn, false);
    assert.deepEqual(at(null), { warn: false, ignored: false, visibility: 'unknown' });
    fs.writeFileSync(path.join(root, '.gitignore'), '.planning/\n');
    assert.deepEqual(S.planningExposure(ctx, () => { throw new Error('asked'); }), { warn: false, ignored: true, visibility: 'not-asked' });
  });

  test('the CLI: --brief prints paths for a prompt, and nothing when there is nothing', (t) => {
    const { root } = repo(t, { 'a.ts': 'x', [`${D}/adr/0001-x.md`]: 'x', '.planning/SECURITY-STRATEGY.md': 'x' });
    const run = (cwd, ...a) => runNode([TOOLS, 'project', ...a], { cwd, env: isolatedEnv({ home: root }) }).stdout;
    assert.equal(run(root, 'strategies', '--brief'), `- .planning/SECURITY-STRATEGY.md (SECURITY-STRATEGY)\n- ${D}/adr/ (1 decision records; open the ones whose title matches this task)\n`);
    assert.equal(JSON.parse(run(root, 'strategies')).standalone, true);
    const { root: bare } = repo(t, { 'a.ts': 'x' });
    assert.equal(run(bare, 'strategies', '--brief'), '');
  });
});

describe('#150 workflows', () => {
  const SEVEN = ['model-domain', 'recommend-architecture', 'security-strategy', 'frontend-architecture', 'testing-strategy', 'infrastructure-strategy', 'cicd-strategy'];

  test('no strategy stops for a missing PROJECT.md any more; an empty repository still goes to new-project', () => {
    for (const s of SEVEN) assert.match(read('workflows', `${s}.md`), /\*\*If `NO_PROJECT`:\*\* read `@~\/\.claude\/gsd-core\/references\/strategy-standalone\.md`/, s);
    assert.match(read('references', 'strategy-standalone.md'), /`has_code: false`.*new-project/s);
  });

  test('the standalone mode respects an existing log and asks before publishing', () => {
    const doc = read('references', 'strategy-standalone.md');
    assert.match(doc, /Never copy it, renumber it, reformat it or move it/);
    assert.match(doc, /gsd_run project exposure/);
    assert.match(doc, /Do not create PROJECT\.md/);
  });

  test('quick receives the sources, onboard offers a strategy, and the milestone audit looks again', () => {
    assert.match(read('workflows', 'quick.md'), /gsd_run project strategies --brief/);
    assert.match(read('workflows', 'onboard.md'), /One strategy can run on its own/);
    assert.match(read('workflows', 'audit-milestone.md'), /audit-milestone\/steps\/strategy-review\.md/);
    assert.match(read('workflows', 'audit-milestone', 'steps', 'strategy-review.md'), /Never report it as fine/);
  });

  test('every strategy points to the roadmap, as the chain says, and no text assumes a staging environment', () => {
    for (const s of SEVEN) for (const line of read('workflows', `${s}.md`).split(/\r?\n/)) if (line.startsWith('Next: ')) assert.doesNotMatch(line, /plan-phase/, `${s}: ${line}`);
    for (const f of [['references', 'security-posture.md'], ['workflows', 'security-strategy.md'], ['templates', 'security-strategy.md']]) assert.doesNotMatch(read(...f), /DAST.on.staging/, f.join('/'));
  });
});
