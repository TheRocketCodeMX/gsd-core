/**
 * Project — PROJECT.md section query operations (Mode, Strategy Plan, skip-ledger).
 *
 * Structured, placeholder-aware reads of PROJECT.md's `## Mode` and `## Strategy Plan`
 * sections — replacing the fragile inline `sed`/`grep` reads in the strategy workflows.
 * The key advantage over grep: `is_placeholder` distinguishes a FILLED value (e.g.
 * `brownfield-extend`) from the unfilled template enum placeholder
 * (`[greenfield | brownfield-extend | rewrite/refactor]`), which grep cannot.
 *
 * ADR-457 build-at-publish: TypeScript source of truth; compiled to a gitignored
 * gsd-core/bin/lib/project.cjs at pack/test time.
 */

import fs from 'node:fs';
import path from 'node:path';
// FORK: re-homed in the v2.0.0 realignment — upstream retired the core.cjs
// re-export spine (epic #1267); output()/error() now live in io.cjs.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import io = require('./io.cjs');
const { output, error } = io;
// eslint-disable-next-line @typescript-eslint/no-require-imports
import planningWorkspace = require('./planning-workspace.cjs');
const { planningDir } = planningWorkspace;
// eslint-disable-next-line @typescript-eslint/no-require-imports -- onboard-projection.cjs is an export= CommonJS module
import onboardProjection = require('./onboard-projection.cjs');
const { listCodebaseMapFiles, REQUIRED_CODEBASE_MAP_FILES } = onboardProjection;
import type { ProjectContext } from './project-context.cjs';
import { platformWriteSync } from './shell-command-projection.cjs';
import { splitLines } from './text-lines.cjs';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #150 CommonJS `export =` module
import strategySources = require('./strategy-sources.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #154 CommonJS `export =` module
import accessGuards = require('./access-guards.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #155 CommonJS `export =` module
import ciHealthModule = require('./ci-health.cjs');

// ─── Types ────────────────────────────────────────────────────────────────────

interface ModeResult {
  found: boolean;
  origin: string | null;
  design_input: string | null;
  code_quality: string | null;
  combination: string | null;
  is_placeholder: boolean;
  has_provided_design: boolean;
}

interface StrategyStep {
  step: string;
  /** The table cell, verbatim. */
  status: string;
  /**
   * #86: true when the row's own status is `skipped` OR the step has an active
   * skip-ledger line. The ledger (not the row) is where a declined step is
   * recorded, so the advance driver must read this flag, not only `status`.
   */
  skipped: boolean;
  /**
   * matrix119-A F9: true when the step cell is not a known strategy skill name
   * (KNOWN_STRATEGY_STEPS). PROJECT.md can come from a cloned repo, and step names
   * flow into `Skill(skill="gsd-<step>")` dispatches, so an invalid row is reported
   * (never silently dropped) and is never the next target.
   */
  invalid: boolean;
}

/**
 * The step names a `## Strategy Plan` row may carry: the canonical strategy spine
 * (gsd-core/references/strategy-flow.md, "Canonical spine") plus `map-codebase`,
 * the brownfield-extend exploration strategy-flow.md prepends. Each is a shipped
 * `gsd-<name>` skill. tests/project-query-verbs.test.cjs keeps this in step with
 * the spine line.
 */
const KNOWN_STRATEGY_STEPS: ReadonlySet<string> = new Set([
  'legacy-inventory',
  'discover-product',
  'model-domain',
  'recommend-architecture',
  'security-strategy',
  'frontend-architecture',
  'testing-strategy',
  'infrastructure-strategy',
  'cicd-strategy',
  'map-codebase',
]);
const STEP_NAME_RE = /^[a-z][a-z0-9-]*$/;

function isValidStrategyStep(step: string): boolean {
  return STEP_NAME_RE.test(step) && KNOWN_STRATEGY_STEPS.has(step);
}

interface SkipLedgerEntry {
  reason: string;
  date: string | null;
}

interface StrategyPlanResult {
  found: boolean;
  archetype: string | null;
  recommended_path: string | null;
  steps: StrategyStep[];
  next_recommended: string | null;
}

interface StrategySkippedResult {
  found: boolean;
  skill: string;
  skipped: boolean;
  reason: string | null;
  date: string | null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Extract a `## <name>` section's body (anchored — `^## name$` to the next `^## `).
 * This is the robust form of the workflows' `sed -n '/## name/,/^## /p'`.
 */
function extractSection(content: string, sectionName: string): string | null {
  const lines = splitLines(content);
  let capturing = false;
  const result: string[] = [];
  const headingPattern = new RegExp(`^##\\s+${sectionName}\\s*$`);
  for (const line of lines) {
    if (headingPattern.test(line)) {
      capturing = true;
      continue;
    }
    if (capturing && /^##\s/.test(line)) break;
    if (capturing) result.push(line);
  }
  return result.length > 0 ? result.join('\n') : null;
}

/** Strip a trailing HTML comment and surrounding whitespace from a field value. */
function cleanFieldValue(value: string): string {
  return value.replace(/<!--[\s\S]*?-->/g, '').trim();
}

/** A value is a template placeholder if it still looks like `[a | b | c]`. */
function isPlaceholderValue(value: string | null): boolean {
  if (!value) return false;
  return /^\[.*\]$/.test(value.trim());
}

/** Pull `- **Field:** value` from a Mode section body. Anchored to line-start (a bullet)
 *  so it can't accidentally match a field-like phrase nested elsewhere in the section. */
function matchModeField(section: string, field: string): string | null {
  const re = new RegExp(`^\\s*[-*]?\\s*\\*\\*${field}:\\*\\*\\s*(.+)`, 'im');
  const m = section.match(re);
  return m ? cleanFieldValue(m[1]) : null;
}

/**
 * Parse the skip-ledger lines of a Strategy Plan section body into a map keyed by
 * the lower-cased skill name. Ledger lines look like `- <skill> — skipped (<reason>, <date>)`
 * (the em-dash separator matches what strategy-flow.md / the template prescribe).
 * Single owner of the ledger grammar: `strategy-skipped` and `strategy-plan` (#86)
 * both read through it, so the two verbs can never disagree about a skip.
 */
function parseSkipLedger(section: string): Map<string, SkipLedgerEntry> {
  const ledger = new Map<string, SkipLedgerEntry>();
  for (const line of section.split('\n')) {
    const m = line.match(/^\s*-\s*([^—|]+?)\s*—\s*skipped\s*\((.*)\)\s*$/i);
    if (!m) continue;
    const key = m[1].trim().toLowerCase();
    if (ledger.has(key)) continue; // first line wins (matches the pre-#86 scan order)
    const inner = m[2].trim();
    // Split a trailing date (YYYY-MM-DD) off the reason if present.
    const dateMatch = inner.match(/,\s*(\d{4}-\d{2}-\d{2})\s*$/);
    const date = dateMatch ? dateMatch[1] : null;
    const reason = dateMatch ? inner.slice(0, dateMatch.index).trim() : inner;
    ledger.set(key, { reason, date });
  }
  return ledger;
}

/**
 * #92: PROJECT.md is SHARED across workstreams — it lives at the planning root
 * (gsd-core/references/workstream-flag.md), never under `.planning/workstreams/<ws>/`.
 * `planningPaths(cwd).project` is workstream-scoped, so under an active workstream
 * (GSD_WORKSTREAM / `--ws`) every verb here used to return found:false. This calls
 * upstream's own shared-root rule — the exact expression init.new-milestone uses
 * for `project_path` (`planningDir(cwd, null)` suppresses the workstream segment
 * and still honours GSD_PROJECT) — for readers and the strategy-done writer alike.
 */
function projectMdPath(ctx: ProjectContext): string {
  return path.join(planningDir(ctx, null), 'PROJECT.md');
}

function readProjectContent(ctx: ProjectContext): string | null {
  const projectPath = projectMdPath(ctx);
  if (!fs.existsSync(projectPath)) return null;
  try {
    return fs.readFileSync(projectPath, 'utf-8');
  } catch {
    return null;
  }
}

// ─── project.mode ───────────────────────────────────────────────────────────────

function cmdProjectMode(ctx: ProjectContext, raw: boolean): void {
  const content = readProjectContent(ctx);
  const empty: ModeResult = {
    found: false, origin: null, design_input: null, code_quality: null,
    combination: null, is_placeholder: false, has_provided_design: false,
  };
  if (content === null) { output(empty, raw, ''); return; }

  const rawSection = extractSection(content, 'Mode');
  if (rawSection === null) { output(empty, raw, ''); return; }
  // Mode fields are always top-level bullets — ignore any nested subheading (### …) so a
  // field-like line under a subsection can't leak into the parse.
  const section = rawSection.split(/\n#{3,}\s/)[0];

  const origin = matchModeField(section, 'Origin');
  const design_input = matchModeField(section, 'Design input');
  const code_quality = matchModeField(section, 'Code-quality baseline');
  const combination = matchModeField(section, 'Combination');

  // The Mode block is "unfilled" when its primary axis is still the bracket placeholder.
  const is_placeholder = isPlaceholderValue(origin) || (origin === null && isPlaceholderValue(design_input));

  // A provided design is present only when Design input is FILLED and not "none".
  const has_provided_design =
    design_input !== null &&
    !isPlaceholderValue(design_input) &&
    !/^none\b/i.test(design_input.trim()) &&
    design_input.trim().length > 0;

  output(
    { found: true, origin, design_input, code_quality, combination, is_placeholder, has_provided_design },
    raw,
    has_provided_design ? 'has_provided_design' : (is_placeholder ? 'placeholder' : (origin || '')),
  );
}

// ─── project.strategy-plan ──────────────────────────────────────────────────────

/**
 * matrix1201-B F3: `map-codebase` is upstream's workflow and never runs `strategy-done`, so
 * its row would stay `recommended` after mapping and /gsd-next would route back to it. The
 * step is satisfied by its artifact: a complete codebase map (the same seven documents
 * new-project's `has_codebase_map` counts) reads as `done`. Read-only: PROJECT.md is untouched.
 */
function stepStatus(ctx: ProjectContext, step: string, status: string): string {
  if (step !== 'map-codebase' || /^(done|skipped)$/i.test(status)) return status;
  return listCodebaseMapFiles(ctx).length === REQUIRED_CODEBASE_MAP_FILES.length ? 'done' : status;
}

/**
 * The filled `| Step | Status |` rows of a Strategy Plan section, in order. Skips
 * the header, separator, and bracketed placeholder rows
 * (`| [model-domain] | [recommended] |`). Taking the first two cells is robust to
 * a stray extra column (off-spec but harmless).
 */
function parseStrategyRows(section: string): Array<{ step: string; status: string }> {
  const rows: Array<{ step: string; status: string }> = [];
  for (const line of section.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 2) continue;
    const [step, status] = cells;
    if (/^step$/i.test(step) || /^-+$/.test(step)) continue;        // header / separator
    if (/^\[.*\]$/.test(step) || /^\[.*\]$/.test(status)) continue; // unfilled placeholder
    rows.push({ step, status });
  }
  return rows;
}

function cmdProjectStrategyPlan(ctx: ProjectContext, raw: boolean): void {
  const content = readProjectContent(ctx);
  const empty: StrategyPlanResult = {
    found: false, archetype: null, recommended_path: null, steps: [], next_recommended: null,
  };
  if (content === null) { output(empty, raw, ''); return; }

  const section = extractSection(content, 'Strategy Plan');
  if (section === null) { output(empty, raw, ''); return; }

  const archMatch = section.match(/\*\*Archetype:\*\*\s*(.+)/i);
  const archetype = archMatch ? cleanFieldValue(archMatch[1]) : null;
  const pathMatch = section.match(/\*\*Recommended path:\*\*\s*(.+)/i);
  const recommended_path = pathMatch ? cleanFieldValue(pathMatch[1]) : null;

  const ledger = parseSkipLedger(section);
  const steps: StrategyStep[] = [];
  for (const { step, status } of parseStrategyRows(section)) {
    const skipped = /^skipped$/i.test(status) || ledger.has(step.toLowerCase());
    steps.push({ step, status: stepStatus(ctx, step, status), skipped, invalid: !isValidStrategyStep(step) });
  }

  // #86: a ledgered skip is a decision — never the next target, even though its
  // row keeps the `recommended` status it was planned with. matrix119-A F9: an
  // invalid step name is never the next target either.
  const next = steps.find((s) => /^recommended$/i.test(s.status) && !s.skipped && !s.invalid);
  const next_recommended = next ? next.step : null;

  output(
    { found: true, archetype, recommended_path, steps, next_recommended },
    raw,
    next_recommended || '',
  );
}

// ─── project.strategy-skipped ───────────────────────────────────────────────────

/**
 * Is `<skill>` skipped? A skip-ledger line (with its reason and date) or a
 * Strategy Plan row whose own Status is `skipped` (reason/date null) — the same
 * two signals `strategy-plan` reads, so the two verbs agree.
 */
function cmdProjectStrategySkipped(ctx: ProjectContext, skill: string | undefined, raw: boolean): void {
  const target = (skill || '').trim();
  const empty: StrategySkippedResult = {
    found: false, skill: target, skipped: false, reason: null, date: null,
  };
  if (!target) { error('project strategy-skipped requires a <skill> argument'); return; }

  const content = readProjectContent(ctx);
  if (content === null) { output(empty, raw, 'false'); return; }

  const section = extractSection(content, 'Strategy Plan');
  if (section === null) { output({ ...empty, found: true }, raw, 'false'); return; }

  const entry = parseSkipLedger(section).get(target.toLowerCase());
  if (entry) {
    output({ found: true, skill: target, skipped: true, reason: entry.reason, date: entry.date }, raw, 'true');
    return;
  }
  // matrix1210-B F3: a row whose own Status is `skipped` is a skip too, the same
  // rule strategy-plan applies (#86), even without a ledger line (no reason/date).
  if (parseStrategyRows(section).some((r) => r.step.toLowerCase() === target.toLowerCase() && /^skipped$/i.test(r.status))) {
    output({ found: true, skill: target, skipped: true, reason: null, date: null }, raw, 'true');
    return;
  }

  output({ found: true, skill: target, skipped: false, reason: null, date: null }, raw, 'false');
}

// ─── project.strategy-done ──────────────────────────────────────────────────────

/**
 * Deterministic WRITE verb: flip a `## Strategy Plan` table row's status to `done`.
 *
 * Closes the Strategy-Plan lifecycle loop (issue #21 P0-1): every strategy skill
 * calls this at its commit step. Without the flip, rows stay `recommended` forever,
 * `query grounding required` returns [] and the grounding gate passes vacuously.
 *
 * Contract:
 *   - idempotent — an already-`done` row reports { changed: false } and does not rewrite
 *   - unknown step / placeholder-only table / missing PROJECT.md → hard error
 *     (a write verb must not no-op silently: the caller believes the flip happened)
 */
function cmdProjectStrategyDone(ctx: ProjectContext, step: string | undefined, raw: boolean): void {
  const target = (step || '').trim();
  if (!target) { error('project strategy-done requires a <step> argument'); return; }

  const projectPath = projectMdPath(ctx);
  if (!fs.existsSync(projectPath)) {
    error('project strategy-done: .planning/PROJECT.md not found');
    return;
  }
  const content = fs.readFileSync(projectPath, 'utf-8');

  const section = extractSection(content, 'Strategy Plan');
  if (section === null) {
    error('project strategy-done: PROJECT.md has no ## Strategy Plan section');
    return;
  }

  // Rewrite line-by-line, but only inside the Strategy Plan section, so a
  // same-named row in another table elsewhere in PROJECT.md can never be touched.
  const lines = splitLines(content);
  let inSection = false;
  let matched = false;
  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^##\s+Strategy Plan\s*$/.test(line)) { inSection = true; continue; }
    if (inSection && /^##\s/.test(line)) break;
    if (!inSection || !line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 2) continue;
    const [stepCell, statusCell] = cells;
    if (/^step$/i.test(stepCell) || /^:?-+:?$/.test(stepCell)) continue;          // header / separator
    if (/^\[.*\]$/.test(stepCell) || /^\[.*\]$/.test(statusCell)) continue;       // unfilled placeholder
    if (stepCell.toLowerCase() !== target.toLowerCase()) continue;
    matched = true;
    if (statusCell.toLowerCase() === 'done') break; // idempotent no-op
    // Preserve any extra columns; only the Status cell changes.
    const newCells = [...cells];
    newCells[1] = 'done';
    lines[i] = `| ${newCells.join(' | ')} |`;
    changed = true;
    break;
  }

  if (!matched) {
    error(`project strategy-done: step "${target}" not found in ## Strategy Plan`);
    return;
  }
  if (changed) {
    platformWriteSync(projectPath, lines.join('\n'));
  }
  output({ found: true, step: target, status: 'done', changed }, raw, changed ? 'done' : 'already-done');
}

// ─── project.strategies, project.exposure (#150) ───────────────────────────────

/** Which strategy files and decision logs this repository already has. `--brief` prints the paths for a planner's prompt. */
function cmdProjectStrategies(ctx: ProjectContext, brief: boolean, raw: boolean): void {
  const found = strategySources.findSources(ctx);
  if (brief) { const text = strategySources.renderBrief(found, ctx.projectRoot); if (text) process.stdout.write(`${text}\n`); return; }
  output(found, raw, String(found.strategies.length + found.decision_logs.length));
}

/** Would committing `.planning/` publish it? */
function cmdProjectExposure(ctx: ProjectContext, raw: boolean): void {
  const result = strategySources.planningExposure(ctx);
  output(result, raw, String(result.warn));
}

/** Access checks that were commented out or postponed (#154). Named files, or every tracked source file. */
function cmdProjectGuards(ctx: ProjectContext, files: string[], raw: boolean): void {
  const report = accessGuards.findDisabledGuards(ctx, files.length > 0 ? files : undefined);
  output(report, raw, String(report.findings.length));
}

/** What really happens between a change and the main branch: gate, minutes, repeats (#155). Read-only, asks GitHub. */
function cmdProjectCiHealth(ctx: ProjectContext, slug: string | undefined, raw: boolean): void {
  try { output(ciHealthModule.ciHealth(ctx, slug), raw); } catch (err) { error(`project ci-health: ${(err as Error).message}`); }
}

export = {
  cmdProjectCiHealth,
  cmdProjectGuards,
  cmdProjectStrategies,
  cmdProjectExposure,
  cmdProjectMode,
  cmdProjectStrategyPlan,
  cmdProjectStrategySkipped,
  cmdProjectStrategyDone,
};
