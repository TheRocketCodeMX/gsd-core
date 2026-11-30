// docs-guard-exempt: no docs/ file is read; every read targets gsd-core/ workflow/agent sources and tmpdir .planning fixtures.
'use strict';

/**
 * Flow-ordering contract: the roadmap is generated ONCE, at the strategy-chain →
 * build-loop transition, by the `gsd-roadmap` skill — never eagerly before the
 * strategy chain (plan: docs/superpowers/plans/2026-07-14-roadmap-after-strategy-chain.md).
 *
 * These are STATIC string/routing assertions over the shipped workflow prose
 * (the dispatch is LLM-driven, so there is no runtime hook to exercise — we pin
 * the exact routing strings the model is instructed to emit).
 */

const { describe, test } = require('node:test');
const { isolatedEnv } = require('./helpers/isolated-env.cjs');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WF = path.join(ROOT, 'gsd-core', 'workflows');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const newProject = read('gsd-core/workflows/new-project.md');
const newMilestone = read('gsd-core/workflows/new-milestone.md');
const advance = read('gsd-core/workflows/strategy-chain/modes/advance.md');
const roadmapSkill = read('gsd-core/workflows/roadmap.md');
const roadmapCmd = read('commands/gsd/roadmap.md');

// ─── (a) new-project no longer spawns the roadmapper ─────────────────────────

describe('new-project: roadmap creation is deferred (no eager roadmapper spawn)', () => {
  test('new-project.md does NOT inline-spawn gsd-roadmapper', () => {
    assert.ok(
      !/subagent_type="gsd-roadmapper"/.test(newProject),
      'new-project.md still contains a subagent_type="gsd-roadmapper" spawn — it must be owned by the gsd-roadmap skill'
    );
  });

  test('new-project routes the empty-strategy transition to /gsd:roadmap (not discuss-phase directly)', () => {
    assert.ok(
      /SlashCommand\("\/gsd:roadmap --auto"\)/.test(newProject),
      'new-project auto empty-strategy handoff must invoke SlashCommand("/gsd:roadmap --auto")'
    );
    assert.ok(
      !/SlashCommand\("\/gsd:discuss-phase 1 --auto"\)/.test(newProject),
      'new-project must no longer jump straight to discuss-phase in auto mode — the roadmap step comes first'
    );
  });

  test('new-project persists the roadmap-mode marker for the deferred roadmap', () => {
    assert.ok(/roadmap-mode:/.test(newProject), 'new-project must persist a roadmap-mode marker in PROJECT.md');
  });
});

// ─── (b) advance.md routes through gsd-roadmap before the build loop ─────────

describe('strategy-chain advance: chain completion routes through gsd-roadmap', () => {
  test('advance.md step-4 dispatches gsd-roadmap (via the Skill tool)', () => {
    assert.ok(
      /Skill\(skill="gsd-roadmap", args="--auto \$\{GSD_WS\}"\)/.test(advance),
      'advance.md must dispatch Skill(skill="gsd-roadmap", args="--auto ${GSD_WS}") when the strategy chain completes (workstream forwarded, #4456/#4545)'
    );
  });

  test('advance.md does NOT dispatch discuss-phase directly (it goes through gsd-roadmap)', () => {
    assert.ok(
      !/Skill\(skill="gsd-discuss-phase"/.test(advance),
      'advance.md must not dispatch discuss-phase directly — gsd-roadmap performs that hand-off'
    );
  });

  test('advance.md empty-plan fallback also routes through gsd-roadmap', () => {
    // The "Strategy Plan absent or empty" note must point at gsd-roadmap, not discuss-phase.
    const emptyNote = advance.slice(advance.indexOf('Strategy Plan` is absent or empty'));
    assert.ok(
      /gsd-roadmap/.test(emptyNote) && !/gsd-discuss-phase/.test(emptyNote),
      'the empty-strategy-plan fallback in advance.md must dispatch gsd-roadmap, not discuss-phase'
    );
  });

  test('advance.md never spawns an Agent (flat-chain rule #686)', () => {
    assert.ok(!/Agent\(/.test(advance), 'advance.md must dispatch via the Skill tool only — never an Agent spawn');
  });
});

// ─── (c) the gsd-roadmap skill owns the spawn and is born-elaborated ─────────

describe('gsd-roadmap skill: owns the roadmapper spawn, born-elaborated, chains onward', () => {
  test('roadmap.md spawns gsd-roadmapper', () => {
    assert.ok(
      /subagent_type="gsd-roadmapper"/.test(roadmapSkill),
      'the gsd-roadmap skill must own the gsd-roadmapper Agent spawn'
    );
  });

  test('born-elaborated invariant: create-mode writes the elaboration marker when strategy artifacts exist', () => {
    // If strategy artifacts exist at create time, the roadmap must carry the marker so
    // plan-phase §1.6 evaluates `skip` (never flags the fresh roadmap as stale).
    assert.ok(
      /Elaborated against strategy/.test(roadmapSkill),
      'roadmap.md must instruct writing the `Elaborated against strategy` marker'
    );
  });

  test("the marker literal matches plan-phase §1.6's grep literal", () => {
    const planPhase = read('gsd-core/workflows/plan-phase.md');
    const literal = 'Elaborated against strategy';
    assert.ok(planPhase.includes(literal), 'plan-phase §1.6 grep literal drifted');
    assert.ok(roadmapSkill.includes(literal), 'gsd-roadmap marker literal drifted from the §1.6 grep literal');
  });

  test('auto mode chains onward to discuss-phase; --milestone returns without chaining', () => {
    assert.ok(
      /Skill\(skill="gsd-discuss-phase", args="\$\{FIRST_PHASE\} --auto \$\{GSD_WS\}"\)/.test(roadmapSkill),
      'roadmap.md must chain to discuss-phase in auto mode'
    );
    assert.ok(
      /MILESTONE_MODE=true/.test(roadmapSkill) && /do NOT chain/.test(roadmapSkill),
      'roadmap.md must not chain onward in --milestone mode (returns to the caller)'
    );
  });

  test('the idempotency guard mirrors §1.6 (marker + strategy-artifact check)', () => {
    assert.ok(/MODE=create/.test(roadmapSkill) && /MODE=elaborate/.test(roadmapSkill) && /MODE=extend/.test(roadmapSkill));
    assert.ok(/SECURITY-STRATEGY\.md/.test(roadmapSkill), 'guard must probe the strategy artifacts like §1.6');
  });
});

// ─── (d) new-milestone routes through gsd-roadmap (extend mode) ──────────────

describe('new-milestone: roadmap creation routes through gsd-roadmap extend mode', () => {
  test('new-milestone.md does NOT inline-spawn gsd-roadmapper', () => {
    assert.ok(
      !/subagent_type="gsd-roadmapper"/.test(newMilestone),
      'new-milestone.md must delegate the roadmapper spawn to gsd-roadmap'
    );
  });

  test('new-milestone dispatches gsd-roadmap in --milestone mode', () => {
    assert.ok(
      /Skill\(skill="gsd-roadmap", args="--milestone \$\{GSD_WS\}"/.test(newMilestone),
      'new-milestone.md must dispatch Skill(skill="gsd-roadmap", args="--milestone ${GSD_WS}") (workstream forwarded, #4456/#4545)'
    );
  });
});

// ─── (e) skill registration is present ───────────────────────────────────────

describe('gsd-roadmap skill registration', () => {
  test('command shell and workflow body exist', () => {
    assert.ok(fs.existsSync(path.join(WF, 'roadmap.md')));
    assert.ok(fs.existsSync(path.join(ROOT, 'commands', 'gsd', 'roadmap.md')));
    assert.match(roadmapCmd, /name:\s*gsd:roadmap/);
  });

  test('registered in the ns-project router (requires + routing row)', () => {
    const nsProject = read('commands/gsd/ns-project.md');
    assert.ok(/requires:.*\broadmap\b/.test(nsProject), 'roadmap missing from ns-project requires');
    assert.ok(/\|\s*gsd-roadmap\s*\|/.test(nsProject), 'roadmap missing from ns-project routing table');
  });

  test('allowlisted in the skill-consolidation ratchet and a surface cluster', () => {
    // v1.9.0: upstream consolidated tests/enh-2790-skill-consolidation.test.cjs
    // into tests/skill-frontmatter-contract.test.cjs (#1970); its KNOWN_SKILLS
    // allowlist is the successor surface ratchet.
    assert.ok(read('tests/skill-frontmatter-contract.test.cjs').includes("'roadmap.md'"));
    assert.ok(/'roadmap'/.test(read('src/clusters.cts')), 'roadmap missing from src/clusters.cts');
  });
});

// ─── (f) workstream scope: roadmap.md's guard / mode / commit lines, run for real ──
//
// Pre-ship matrix B / F1: roadmap.md used to hard-code `.planning/{REQUIREMENTS,ROADMAP,STATE}.md`,
// so `/gsd-new-milestone --ws X` stopped at the guard ("Run /gsd-new-project first") and the
// commit staged nothing. The fences below are extracted VERBATIM from roadmap.md and executed in
// bash against the real gsd-tools (RUNTIME_DIR → this checkout), once against a workstream
// fixture and once against a flat fixture whose behaviour must be unchanged.

describe('gsd-roadmap honours --ws (upstream #4456/#4545 mechanism, init.new-milestone paths)', () => {
  const os = require('os');
  const { runHook } = require('./helpers/process-seam.cjs');
  const { gitOrThrow, throwIfFailed } = require('./helpers/git-fixture.cjs');
  const { cleanup } = require('./helpers.cjs');
  const { scanFencedBlocks } = require('../gsd-core/bin/lib/markdown-sectionizer.cjs');

  function bashFences(markdown) {
    const lines = markdown.split(/\r?\n/);
    return scanFencedBlocks(lines)
      .filter((b) => /^bash\b/.test(b.infoString))
      .map((b) => lines.slice(b.openLineIdx + 1, b.closeLineIdx).join('\n'));
  }
  const fences = bashFences(roadmapSkill);
  const fenceWith = (needle) => {
    const hit = fences.find((f) => f.includes(needle));
    assert.ok(hit, `roadmap.md has no bash fence containing ${needle}`);
    return hit;
  };
  const step1 = fenceWith('roadmap_guard:');
  const step2 = fenceWith('roadmap_mode:');
  const commit = fenceWith('gsd_run query commit "$MSG"');

  const shell = os.platform() === 'win32' ? null : 'bash';

  function makeProject({ ws }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-roadmap-ws-'));
    const p = (...s) => path.join(dir, '.planning', ...s);
    fs.mkdirSync(p(), { recursive: true });
    fs.writeFileSync(p('PROJECT.md'), '# Project\n\n<!-- roadmap-mode: standard -->\n');
    fs.writeFileSync(p('config.json'), '{\n  "commit_docs": true\n}\n');
    if (ws) {
      fs.mkdirSync(p('workstreams', ws), { recursive: true });
      fs.writeFileSync(p('workstreams', ws, 'REQUIREMENTS.md'), '# Requirements\n\n- [ ] **NOTIF-01**: push\n');
      fs.writeFileSync(p('workstreams', ws, 'STATE.md'), '---\nmilestone: v1.0\n---\n# State\n');
    } else {
      fs.writeFileSync(p('REQUIREMENTS.md'), '# Requirements\n\n- [ ] **CORE-01**: thing\n');
      fs.writeFileSync(p('STATE.md'), '---\nmilestone: v1.0\n---\n# State\n');
    }
    gitOrThrow(['init', '-q'], { cwd: dir });
    gitOrThrow(['config', 'user.email', 't@example.com'], { cwd: dir });
    gitOrThrow(['config', 'user.name', 't'], { cwd: dir });
    gitOrThrow(['config', 'commit.gpgsign', 'false'], { cwd: dir });
    gitOrThrow(['add', '.'], { cwd: dir });
    gitOrThrow(['commit', '-q', '-m', 'init'], { cwd: dir });
    return dir;
  }

  function run(dir, fence, args, extraEnv = {}) {
    // Later fences rely on the `gsd_run` shim the Step-1 fence exports onto PATH (CLAUDE_ENV_FILE).
    const PATH = [path.join(ROOT, 'gsd-core', 'bin'), process.env.PATH].join(path.delimiter);
    // #4635: isolatedEnv strips every ambient GSD_*; a scope the test sets rides `override`.
    const env = isolatedEnv({ home: dir, path: PATH, override: { RUNTIME_DIR: ROOT, ...extraEnv } });
    // #5143: each fence captures the typed text once through a quoted heredoc whose body is
    // the `$ARGUMENTS` token; the runtime puts the typed text there. Emulate that substitution
    // (and only that) so the extracted fence runs as deployed.
    const marker = '\n$ARGUMENTS\nGSD_ARGS_END';
    assert.ok(fence.includes(marker), 'roadmap.md fence must carry the argument capture block');
    const script = fence.replace(marker, () => `\n${args}\nGSD_ARGS_END`);
    const r = runHook('-c', [script], { interpreter: 'bash', cwd: dir, env });
    throwIfFailed(r, 'bash <roadmap.md fence>');
    return r.stdout;
  }

  function committedFiles(dir) {
    return gitOrThrow(['show', '--name-only', '--format=%s', 'HEAD'], { cwd: dir }).trim().split('\n');
  }

  test('workstream: guard passes with --ws, resolves the workstream paths, PROJECT.md stays shared', { skip: shell ? false : 'bash fences' }, () => {
    const dir = makeProject({ ws: 'notif' });
    try {
      const out = run(dir, step1, '--milestone --ws notif');
      assert.match(out, /roadmap_guard: ok/);
      assert.match(out, /project=\S*\/\.planning\/PROJECT\.md /);
      assert.match(out, /requirements=\S*\/\.planning\/workstreams\/notif\/REQUIREMENTS\.md /);
      assert.match(out, /roadmap=\S*\/\.planning\/workstreams\/notif\/ROADMAP\.md /);
      assert.match(out, /state=\S*\/\.planning\/workstreams\/notif\/STATE\.md$/m);
      // The F1 dead-end, reproduced: the same project without the flag has no root REQUIREMENTS.md.
      assert.match(run(dir, step1, '--milestone'), /roadmap_guard: no-project/);
    } finally { cleanup(dir); }
  });

  test('workstream: mode detection reads the workstream ROADMAP.md (extend), commit stages the workstream files', { skip: shell ? false : 'bash fences' }, () => {
    const dir = makeProject({ ws: 'notif' });
    try {
      const wsDir = path.join(dir, '.planning', 'workstreams', 'notif');
      assert.match(run(dir, step2, '--milestone --ws notif'), /roadmap_mode: create/);
      fs.writeFileSync(path.join(wsDir, 'ROADMAP.md'), '# Roadmap\n\n### Phase 1: Push\n');
      // The prior milestone's roadmap is committed history, as it is in a real project.
      gitOrThrow(['add', '.'], { cwd: dir });
      gitOrThrow(['commit', '-q', '-m', 'v1.0 roadmap'], { cwd: dir });
      assert.match(run(dir, step2, '--milestone --ws notif'), /roadmap_mode: extend/);
      fs.appendFileSync(path.join(wsDir, 'ROADMAP.md'), '\n### Phase 2: Digest\n');
      fs.appendFileSync(path.join(wsDir, 'STATE.md'), '\nroadmapped\n');
      fs.appendFileSync(path.join(wsDir, 'REQUIREMENTS.md'), '\n| NOTIF-01 | Phase 1 |\n');
      // No MODE handed in: fences are separate shells, so the commit fence must re-derive it (matrix119-B F5).
      run(dir, commit, '--milestone --ws notif');
      const files = committedFiles(dir);
      assert.equal(files[0], 'docs: extend roadmap for milestone ([N] phases added)');
      assert.deepEqual(files.slice(1).filter(Boolean).sort(), [
        '.planning/workstreams/notif/REQUIREMENTS.md',
        '.planning/workstreams/notif/ROADMAP.md',
        '.planning/workstreams/notif/STATE.md',
      ]);
      assert.equal(gitOrThrow(['status', '--porcelain'], { cwd: dir }).trim(), '', 'nothing left untracked/unstaged');
    } finally { cleanup(dir); }
  });

  test('flat (no workstream): guard, mode and commit behave exactly as before — root .planning/ files', { skip: shell ? false : 'bash fences' }, () => {
    const dir = makeProject({ ws: null });
    try {
      const out = run(dir, step1, '--auto');
      assert.match(out, /roadmap_guard: ok/);
      assert.match(out, /requirements=\S*\/\.planning\/REQUIREMENTS\.md /);
      assert.match(out, /roadmap=\S*\/\.planning\/ROADMAP\.md /);
      assert.match(run(dir, step2, '--auto'), /roadmap_mode: create/);
      fs.writeFileSync(path.join(dir, '.planning', 'ROADMAP.md'), '# Roadmap\n\n### Phase 1: Core\n');
      fs.appendFileSync(path.join(dir, '.planning', 'STATE.md'), '\nroadmapped\n');
      fs.appendFileSync(path.join(dir, '.planning', 'REQUIREMENTS.md'), '\n| CORE-01 | Phase 1 |\n');
      run(dir, commit, '--auto');
      const files = committedFiles(dir);
      assert.equal(files[0], 'docs: create roadmap ([N] phases)');
      assert.deepEqual(files.slice(1).filter(Boolean).sort(), [
        '.planning/REQUIREMENTS.md',
        '.planning/ROADMAP.md',
        '.planning/STATE.md',
      ]);
    } finally { cleanup(dir); }
  });

  // Pre-ship matrix119-B F5: the commit fence tested $MODE, which only the Step-2 fence sets, so
  // every subject read "create roadmap". It now re-derives the mode from the roadmap as committed
  // before this run (HEAD) — the working-tree file was just written by the roadmapper.
  test('flat elaborate: an existing committed roadmap rewritten by the roadmapper commits as elaborate, not create', { skip: shell ? false : 'bash fences' }, () => {
    const dir = makeProject({ ws: null });
    try {
      const roadmap = path.join(dir, '.planning', 'ROADMAP.md');
      fs.writeFileSync(roadmap, '# Roadmap\n\n### Phase 1: Core\n');
      fs.writeFileSync(path.join(dir, '.planning', 'SECURITY-STRATEGY.md'), '# Security\n');
      gitOrThrow(['add', '.'], { cwd: dir });
      gitOrThrow(['commit', '-q', '-m', 'coarse roadmap'], { cwd: dir });
      assert.match(run(dir, step2, '--auto'), /roadmap_mode: elaborate/);
      fs.writeFileSync(roadmap, '# Roadmap\n\n**Elaborated against strategy:** SECURITY-STRATEGY.md (2026-10-28)\n\n### Phase 1: Core\n');
      run(dir, commit, '--auto');
      assert.equal(committedFiles(dir)[0], 'docs: elaborate roadmap against strategy');
    } finally { cleanup(dir); }
  });

  // Pre-ship matrix120-A F4 / B F5 (upstream #5548's idiom): a git hook or wrapper exports
  // GIT_DIR / GIT_WORK_TREE. The commit fence's raw `git ls-tree HEAD` then read the OTHER repo's
  // HEAD (no roadmap there → "create"), while the commit itself (gsd_run, scrubbed upstream) landed
  // here. With the fence scrubbing them first, the subject follows the cwd repo.
  test('commit fence: an inherited GIT_DIR / GIT_WORK_TREE does not redirect the mode probe', { skip: shell ? false : 'bash fences' }, () => {
    const dir = makeProject({ ws: null });
    const decoy = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-roadmap-decoy-'));
    try {
      gitOrThrow(['init', '-q'], { cwd: decoy });
      fs.writeFileSync(path.join(decoy, 'decoy.txt'), 'decoy\n');
      gitOrThrow(['add', '.'], { cwd: decoy });
      gitOrThrow(['-c', 'user.name=z', '-c', 'user.email=z@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'decoy'], { cwd: decoy });
      const decoyHead = gitOrThrow(['rev-parse', 'HEAD'], { cwd: decoy }).trim();
      const roadmap = path.join(dir, '.planning', 'ROADMAP.md');
      fs.writeFileSync(roadmap, '# Roadmap\n\n### Phase 1: Core\n');
      fs.writeFileSync(path.join(dir, '.planning', 'SECURITY-STRATEGY.md'), '# Security\n');
      gitOrThrow(['add', '.'], { cwd: dir });
      gitOrThrow(['commit', '-q', '-m', 'coarse roadmap'], { cwd: dir });
      fs.writeFileSync(roadmap, '# Roadmap\n\n**Elaborated against strategy:** SECURITY-STRATEGY.md (2026-11-03)\n\n### Phase 1: Core\n');
      run(dir, commit, '--auto', {
        GIT_DIR: path.join(decoy, '.git'),
        GIT_WORK_TREE: decoy,
        GIT_INDEX_FILE: path.join(decoy, '.git', 'index'),
      });
      assert.equal(committedFiles(dir)[0], 'docs: elaborate roadmap against strategy');
      assert.equal(gitOrThrow(['rev-parse', 'HEAD'], { cwd: decoy }).trim(), decoyHead, 'the decoy repo is untouched');
    } finally { cleanup(dir); cleanup(decoy); }
  });

  // Pre-ship matrix120-B F4: the template-mode fence fell back to `[ "$AUTO_MODE" = true ] && mvp`,
  // but AUTO_MODE is set only in the Step-1 fence — a separate shell — so a yolo + auto_advance
  // project with no roadmap-mode marker always got the standard template. Run verbatim in its own
  // shell (only the `$ARGUMENTS` substitution applied).
  test('template mode: the auto → MVP default is computed in the fence that uses it (separate shell)', { skip: shell ? false : 'bash fences' }, () => {
    const templateMode = fenceWith('PROJECT_MODE=$(');
    const projectMode = (dir, args) => {
      const out = run(dir, `${templateMode}\necho "PROJECT_MODE=$PROJECT_MODE"`, args);
      return (out.match(/^PROJECT_MODE=(\S*)$/m) || [])[1];
    };
    const dir = makeProject({ ws: null });
    try {
      const project = path.join(dir, '.planning', 'PROJECT.md');
      const config = path.join(dir, '.planning', 'config.json');
      fs.writeFileSync(project, '# Project\n');
      fs.writeFileSync(config, JSON.stringify({ commit_docs: true, mode: 'yolo', workflow: { auto_advance: true } }));
      assert.equal(projectMode(dir, ''), 'mvp', 'yolo + auto_advance, no marker → MVP template');
      fs.writeFileSync(config, JSON.stringify({ commit_docs: true, mode: 'interactive' }));
      assert.equal(projectMode(dir, '--auto'), 'mvp', '--auto, no marker → MVP template');
      assert.equal(projectMode(dir, ''), 'standard', 'interactive, no flag, no marker → standard');
      fs.writeFileSync(project, '# Project\n\n<!-- roadmap-mode: standard -->\n');
      assert.equal(projectMode(dir, '--auto'), 'standard', 'the persisted Step-7.5 choice wins over auto');
    } finally { cleanup(dir); }
  });

  // Pre-ship matrix1201-B F1: Step 5 hard-coded phase 1. After /gsd-new-milestone (chain end ->
  // gsd-roadmap --auto, elaborate) phase 1 is an ARCHIVED phase of a shipped milestone, and under
  // milestone-prefixed ids there is no phase "1" at all (the first is 1-01), so discuss-phase ran on
  // a shipped phase or printed "Phase 1 not found". The route fence now asks roadmap.analyze (the
  // milestone-scoped, convention-aware owner) for the active milestone's next phase. Run verbatim.
  test('route: the onward phase is the active milestone next phase, never a hard-coded 1', { skip: shell ? false : 'bash fences' }, () => {
    const route = fenceWith('FIRST_PHASE=');
    const firstPhase = (dir, args) => (run(dir, route, args).match(/^FIRST_PHASE=(\S*)$/m) || [])[1];
    const dir = makeProject({ ws: null });
    try {
      const planning = path.join(dir, '.planning');
      const archived = path.join(planning, 'milestones', 'v1.0-phases', '01-foundation');
      fs.mkdirSync(archived, { recursive: true });
      fs.writeFileSync(path.join(archived, '01-01-PLAN.md'), '# plan\n');
      fs.writeFileSync(path.join(planning, 'STATE.md'), '---\nmilestone: v1.1\n---\n# State\n');
      fs.writeFileSync(path.join(planning, 'ROADMAP.md'), [
        '# Roadmap', '', '<details>', '<summary>v1.0 MVP (Phases 1-2) — SHIPPED</summary>', '',
        '- [x] **Phase 1: Foundation**', '- [x] **Phase 2: Auth**', '', '</details>', '',
        '### 🚧 v1.1 Payments', '', '- [ ] **Phase 3: Checkout**', '- [ ] **Phase 4: Refunds**', '',
        '### Phase 3: Checkout', '**Goal**: pay', '', '### Phase 4: Refunds', '**Goal**: refund', '',
      ].join('\n'));
      assert.equal(firstPhase(dir, '--auto'), '3', 'after a shipped milestone the route targets the new milestone, not archived phase 1');
      fs.writeFileSync(path.join(planning, 'config.json'), JSON.stringify({ commit_docs: true, phase_id_convention: 'milestone-prefixed' }));
      fs.writeFileSync(path.join(planning, 'STATE.md'), '---\nmilestone: v2.0\n---\n# State\n');
      fs.writeFileSync(path.join(planning, 'ROADMAP.md'), [
        '# Roadmap', '', '## Milestone v2.0 Payments', '', '- [ ] **Phase 2-01: Checkout**', '- [ ] **Phase 2-02: Refunds**', '',
        '### Phase 2-01: Checkout', '**Goal**: pay', '', '### Phase 2-02: Refunds', '**Goal**: refund', '',
      ].join('\n'));
      assert.equal(firstPhase(dir, ''), '2-01', 'milestone-prefixed ids route to the whole M-NN id');
    } finally { cleanup(dir); }
    const ws = makeProject({ ws: 'notif' });
    try {
      const wsDir = path.join(ws, '.planning', 'workstreams', 'notif');
      fs.writeFileSync(path.join(wsDir, 'ROADMAP.md'), '# Roadmap\n\n- [ ] **Phase 1: Push**\n- [ ] **Phase 2: Digest**\n\n### Phase 1: Push\n**Goal**: push\n\n### Phase 2: Digest\n**Goal**: digest\n');
      const done = path.join(wsDir, 'phases', '01-push');
      fs.mkdirSync(done, { recursive: true });
      fs.writeFileSync(path.join(done, '01-01-PLAN.md'), '# plan\n');
      fs.writeFileSync(path.join(done, '01-01-SUMMARY.md'), '# summary\n');
      fs.writeFileSync(path.join(done, '01-VERIFICATION.md'), '---\nstatus: passed\n---\n');
      assert.equal(firstPhase(ws, '--auto --ws notif'), '2', 'the workstream roadmap is read under --ws');
    } finally { cleanup(ws); }
  });

  test('onward dispatches and pointers carry ${GSD_WS}', () => {
    assert.ok(roadmapSkill.includes('Skill(skill="gsd-discuss-phase", args="${FIRST_PHASE} --auto ${GSD_WS}")'));
    assert.ok(roadmapSkill.includes('/gsd:discuss-phase ${FIRST_PHASE} ${GSD_WS}'));
    assert.ok(newMilestone.includes('Skill(skill="gsd-roadmap", args="--milestone ${GSD_WS}")'));
    assert.ok(advance.includes('Skill(skill="gsd-roadmap", args="--auto ${GSD_WS}")'));
  });
});

// Pre-ship matrix1230-B F1 / matrix1230-A K5: new-project Step 8's commit (rewritten by the fork when the
// roadmap moved to /gsd-roadmap) named "$INSTRUCTION_FILE", which only the runtime-detection fence sets.
// Run alone in a fresh shell it passed an empty pathspec, the commit failed (staging_failed) and
// PROJECT.md / REQUIREMENTS.md stayed uncommitted. The fence now derives the file from the runtime the
// orchestrator fills in, and refuses when that placeholder was left unfilled.
describe('new-project Step 8: the finalize commit runs alone in a fresh shell (matrix1230-B F1)', { skip: process.platform === 'win32' ? 'bash fences' : false }, () => {
  const os = require('os');
  const { runHook } = require('./helpers/process-seam.cjs');
  const { gitOrThrow } = require('./helpers/git-fixture.cjs');
  const { cleanup } = require('./helpers.cjs');
  const { scanFencedBlocks } = require('../gsd-core/bin/lib/markdown-sectionizer.cjs');

  function finalizeFence() {
    const lines = newProject.split(/\r?\n/);
    const b = scanFencedBlocks(lines).find((x) => x.closeLineIdx !== -1 && /^bash\b/.test(x.infoString)
      && lines.slice(x.openLineIdx + 1, x.closeLineIdx).some((l) => l.includes('"docs: finalize project context"')));
    assert.ok(b, 'new-project.md has a bash fence with the finalize commit');
    return lines.slice(b.openLineIdx + 1, b.closeLineIdx).join('\n');
  }
  function project() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-np-finalize-'));
    for (const [rel, body] of [['.planning/config.json', '{"commit_docs":true}\n'], ['.gitignore', '.home/\n']]) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), body);
    }
    for (const a of [['init', '-q'], ['config', 'user.email', 't@example.com'], ['config', 'user.name', 't'], ['config', 'commit.gpgsign', 'false'], ['add', '.'], ['commit', '-qm', 'init']]) gitOrThrow(a, { cwd: dir });
    fs.writeFileSync(path.join(dir, '.planning', 'PROJECT.md'), '# P\n\n## Strategy Plan\n');
    fs.writeFileSync(path.join(dir, '.planning', 'REQUIREMENTS.md'), '# R\n');
    return dir;
  }
  function run(dir, script) {
    // #4635: isolatedEnv strips every ambient GSD_* (GSD_PROJECT, GSD_WORKSTREAM, GSD_WS); the checkout's gsd_run leads PATH.
    const env = isolatedEnv({ home: path.join(dir, '.home'), path: [path.join(ROOT, 'gsd-core', 'bin'), process.env.PATH].join(path.delimiter), override: { RUNTIME_DIR: ROOT } });
    for (const k of ['INSTRUCTION_FILE', 'RUNTIME']) delete env[k];
    return runHook('-c', [script], { interpreter: 'bash', cwd: dir, env });
  }
  const fill = (fence, runtime) => fence
    .split('"{project_path}"').join('".planning/PROJECT.md"')
    .split('"{requirements_path}"').join('".planning/REQUIREMENTS.md"')
    .split('RUNTIME="{runtime}"').join(`RUNTIME="${runtime}"`);

  for (const [runtime, file] of [['claude', '.claude/CLAUDE.md'], ['codex', 'AGENTS.md']]) {
    test(`runtime ${runtime}: commits PROJECT.md, REQUIREMENTS.md and ${file}`, () => {
      const dir = project();
      try {
        fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        fs.writeFileSync(path.join(dir, file), '# guide\n');   // what Step 8's generate-claude-md wrote
        const r = run(dir, fill(finalizeFence(), runtime));
        assert.equal(r.exitCode, 0, r.stderr);
        const files = gitOrThrow(['show', '--name-only', '--format=%s', 'HEAD'], { cwd: dir }).trim().split('\n');
        assert.equal(files[0], 'docs: finalize project context', `no finalize commit: ${r.stdout}`);
        assert.deepEqual(files.slice(1).filter(Boolean).sort(), ['.planning/PROJECT.md', '.planning/REQUIREMENTS.md', file].sort());
      } finally { cleanup(dir); }
    });
  }

  test('an unfilled runtime placeholder fails closed with a message, committing nothing', () => {
    const dir = project();
    try {
      const head = gitOrThrow(['rev-parse', 'HEAD'], { cwd: dir }).trim();
      const r = run(dir, finalizeFence().split('"{project_path}"').join('".planning/PROJECT.md"').split('"{requirements_path}"').join('".planning/REQUIREMENTS.md"'));
      assert.notEqual(r.exitCode, 0);
      assert.match(r.stderr, /Fill RUNTIME with the runtime detected above/);
      assert.equal(gitOrThrow(['rev-parse', 'HEAD'], { cwd: dir }).trim(), head);
    } finally { cleanup(dir); }
  });
});
