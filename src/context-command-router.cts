'use strict';
/**
 * Context command router — CLI subcommand dispatcher for `gsd-tools context`.
 *
 * feat/context-lifecycle: `context` command family registered via the
 * ADR-959 capability dispatch path:
 *   default → dispatchCapabilityCommand → require(context-command-router.cjs)
 *   → routeContextCommand. The family is registered by
 *   capabilities/context/capability.json.
 *
 * Backing: Task 2's src/context.cts (compiled context.cjs) — provenance
 * frontmatter parsing and deterministic anchored-claim verification for
 * <N>-CONTEXT.md capsules and MASTER-CONTEXT.md.
 *
 * Router signature: { args, cwd, raw, error } — identical to the existing
 * host/capability routers (template: src/learn-command-router.cts).
 *
 * Arg indexing:
 *   args[0] = 'context'      (family — matched by dispatchCapabilityCommand)
 *   args[1] = subcommand     (verify | provenance)
 *   remaining args carry `--file <path>` | `--phase <N>` | `--milestone` flags.
 *
 * Test seams: pass `_context` to inject a mock context module; pass `_core`
 * to inject a mock core module (captures `output` calls without writing to
 * real stdout). The `_`-prefix follows the repo's established seam convention.
 *
 * Lazy require: context.cjs is required INSIDE the route function so it is
 * only loaded when a context command is actually dispatched (learn-router
 * convention).
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
import fs = require('node:fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import path = require('node:path');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #143 CommonJS import
import os = require('node:os');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import io = require('./io.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import commandRoutingHub = require('./command-routing-hub.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import cjsCommandRouterAdapter = require('./cjs-command-router-adapter.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import planningWorkspace = require('./planning-workspace.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import phaseLocator = require('./phase-locator.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
import phaseId = require('./phase-id.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #142 CommonJS `export =` module
import contextHealthModule = require('./context-health.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #143 CommonJS `export =` module
import contextBackup = require('./context-backup.cjs');

const { ERROR_REASON } = io;
const { makeInvalidArgs } = commandRoutingHub;
const { routeHubCommandFamily } = cjsCommandRouterAdapter;
const { planningDir, planningPaths, resolvePhaseIdConvention, findContextMdIn } = planningWorkspace;
const { findPhaseInternal, listAllPhaseDirs } = phaseLocator;
const { scopeToPhase } = phaseId;

// ─── Types ────────────────────────────────────────────────────────────────────

/** The resolved ProjectContext (ADR-4908), typed from the module that consumes it: lint forbids importing project-context in a router. */
type ContextCtx = Parameters<typeof planningDir>[0];

interface ContextModule {
  verifyContextFile(cwd: string, filePath: string, date: string): unknown;
  parseContextProvenance(text: string): unknown;
}

interface CoreModule {
  output(value: unknown, raw: boolean): void;
}

interface RouteContextCommandOptions {
  args: string[];
  cwd: string;
  raw: boolean;
  ctx: ContextCtx;
  error: (message: string, reason?: string) => void;
  /** Test seam: inject a mock context module. Defaults to the real module. */
  _context?: ContextModule;
  /** Test seam: inject a mock core module to capture output calls. */
  _core?: CoreModule;
}

// Default CoreModule implementation — _core seam overrides for test injection.
const _defaultCore: CoreModule = { output: io.output };

// ─── Helpers ──────────────────────────────────────────────────────────────────

// A phase capsule is the file `init.phase-op` reports as the phase's `context_path` — the one the
// context.md seed writes as `${padded_phase}-CONTEXT.md` and the planner reads. matrix120-B F3: it
// is resolved through the same upstream seams init uses, never a filename grammar of our own: the
// listing is scoped to this phase's own artifacts (`scopeToPhase` — numeric `01-CONTEXT.md`,
// dotted `02.1-CONTEXT.md`, bracket-migrated dirs and custom ids like `AUTH-CONTEXT.md`, #5186),
// then `findContextMdIn` picks the capsule. The old numeric-only filter never saw a custom-id
// capsule, and took another phase's `05-CONTEXT.md` sitting in phase 04's directory. Sorted first
// so the pick is deterministic rather than readdir-order dependent.
function capsulesIn(dir: string): string[] {
  const { files } = findContextMdIn(dir);
  const capsule = findContextMdIn(scopeToPhase([...files].sort(), path.basename(dir)));
  return capsule ? [path.join(dir, capsule)] : [];
}

// #93: resolve the phase directory through upstream's convention-aware phase locator — the
// seam `find-phase`-style consumers (gate-phase-context, refactor-trigger) call — instead of a
// hand-rolled `.planning/phases/<NN>-*` glob. findPhaseInternal reads the ACTIVE planning root
// (`planningDir(cwd)`: GSD_WORKSTREAM / `--ws`), and resolvePhaseIdConvention supplies the
// workstream->root-federated `phase_id_convention`, so a bracket-migrated phase
// (`CA.01-01-foundation`) and a workstream phase (`workstreams/<ws>/phases/01-…`) resolve by
// number exactly like a legacy one. An ambiguous or unknown phase resolves to nothing.
function resolvePhaseCapsules(ctx: ContextCtx, phase: string): string[] {
  if (!phase) return [];
  const found = findPhaseInternal(ctx, phase, resolvePhaseIdConvention(ctx));
  if (!found || !found.found || !found.directory) return [];
  return capsulesIn(path.resolve(ctx.projectRoot, found.directory));
}

// MASTER-CONTEXT.md (shared at the planning root, like PROJECT.md — `planningDir(cwd, null)`)
// + every phase capsule under the ACTIVE planning root's phases dir (#93: workstream-aware via
// planningPaths). The physical directory set comes from upstream's un-windowed phase-dir owner.
function resolveMilestoneFiles(ctx: ContextCtx): string[] {
  const out: string[] = [];
  const master = path.join(planningDir(ctx, null), 'MASTER-CONTEXT.md');
  if (fs.existsSync(master)) out.push(master);
  const phasesDir = planningPaths(ctx).phases;
  const { value: names } = listAllPhaseDirs(phasesDir, { includeSentinels: true });
  for (const name of names) out.push(...capsulesIn(path.join(phasesDir, name)));
  return out;
}

// ─── Implementation ───────────────────────────────────────────────────────────

function routeContextCommand({ args, cwd, raw, error, ctx, _context, _core }: RouteContextCommandOptions): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
  const context: ContextModule = _context ?? require('./context.cjs');
  const c: CoreModule = _core ?? _defaultCore;

  routeHubCommandFamily({
    family: 'context',
    args,
    subcommands: ['verify', 'provenance', 'health', 'setup', 'backup', 'archive'],
    handlers: {
      verify: () => {
        const today = new Date().toISOString().slice(0, 10);
        const fileFlag = args.indexOf('--file');
        const phaseFlag = args.indexOf('--phase');
        let files: string[] = [];
        if (fileFlag !== -1) files = [args[fileFlag + 1]];
        else if (phaseFlag !== -1) files = resolvePhaseCapsules(ctx, args[phaseFlag + 1]);
        else if (args.includes('--milestone')) files = resolveMilestoneFiles(ctx);
        else return makeInvalidArgs('target', 'context verify requires --file, --phase or --milestone', ERROR_REASON.USAGE);
        if (files.length === 0) return makeInvalidArgs('target', 'no matching CONTEXT file found', ERROR_REASON.USAGE);
        const reports = files.map((f) => context.verifyContextFile(cwd, f, today));
        c.output(reports.length === 1 ? reports[0] : reports, raw);
      },
      // #142: read-only decay check of the agent's memory. `--json` for every finding, else a short readable report.
      health: () => {
        const at = args.indexOf('--memory-dir');
        if (at !== -1 && (!args[at + 1] || args[at + 1].startsWith('--'))) return makeInvalidArgs('memory-dir', 'context health --memory-dir requires a folder', ERROR_REASON.USAGE);
        let backupStatusFile: string | undefined;
        try { backupStatusFile = contextBackup.readSetup(ctx)?.backup.status_file; } catch { /* `context setup` reports it */ }
        const report = contextHealthModule.contextHealth(ctx, { backupStatusFile, ...(at === -1 ? {} : { memoryDir: args[at + 1] }) });
        if (args.includes('--json')) c.output(report, false);
        else process.stdout.write(`${contextHealthModule.renderHealth(report)}\n`);
      },
      // #143: with no flags, what was decided (null = nothing yet). With --backup, record a decision.
      setup: () => {
        const flag = (name: string): string | undefined => { const i = args.indexOf(name); const v = i === -1 ? undefined : args[i + 1]; return v && !v.startsWith('--') ? v : undefined; };
        for (const name of ['--backup', '--repo', '--name', '--account', '--status-file', '--reminders']) if (args.includes(name) && flag(name) === undefined) return makeInvalidArgs(name.slice(2), `context setup ${name} requires a value`, ERROR_REASON.USAGE);
        const choice = flag('--backup');
        if (choice === undefined) {
          let setup: ReturnType<typeof contextBackup.readSetup> = null;
          let problem: string | null = null;
          try { setup = contextBackup.readSetup(ctx); } catch (err) { problem = (err as Error).message; process.exitCode = 1; }
          c.output({ setup, problem, file: contextBackup.setupFile(ctx, os.homedir()), schedule_command: setup?.backup.choice === 'private-repo' ? contextBackup.scheduleCommand(ctx) : null }, false);
          return;
        }
        const reminders = flag('--reminders');
        if (reminders !== undefined && reminders !== 'on' && reminders !== 'off') return makeInvalidArgs('reminders', 'context setup --reminders takes on or off', ERROR_REASON.USAGE);
        const result = contextBackup.configure(ctx, { choice, repo: flag('--repo'), name: flag('--name'), account: flag('--account'), statusFile: flag('--status-file'), ...(reminders ? { reminders: reminders === 'on' } : {}) });
        if (!result.ok) return makeInvalidArgs('backup', `context setup: ${result.detail}`, ERROR_REASON.USAGE);
        c.output(result, false);
      },
      // #143: run the backup, or with --restore-to bring the remote copy into an empty folder and compare it.
      backup: () => {
        const at = args.indexOf('--restore-to');
        if (at !== -1 && (!args[at + 1] || args[at + 1].startsWith('--'))) return makeInvalidArgs('restore-to', 'context backup --restore-to requires an empty folder', ERROR_REASON.USAGE);
        const result = at === -1 ? contextBackup.runBackup(ctx) : contextBackup.restore(ctx, args[at + 1]);
        if (!result.ok) process.exitCode = 1;
        c.output(result, false);
      },
      archive: () => {
        const result = contextBackup.archive(ctx);
        if (!result.ok) process.exitCode = 1;
        c.output(result, false);
      },
      provenance: () => {
        const fileFlag = args.indexOf('--file');
        if (fileFlag === -1 || !args[fileFlag + 1]) return makeInvalidArgs('file', 'context provenance requires --file <path>', ERROR_REASON.USAGE);
        c.output(context.parseContextProvenance(fs.readFileSync(path.resolve(cwd, args[fileFlag + 1]), 'utf8')), raw);
      },
    },
    unknownMessage: (_subcommand: string, available: string[]) =>
      `Unknown context subcommand. Available: ${available.join(', ')}`,
    error,
    cwd,
    raw,
  });
}

export = {
  routeContextCommand,
};
