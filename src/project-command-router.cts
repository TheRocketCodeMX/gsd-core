'use strict';
/**
 * Project command router — manifest-backed project.* subcommand router
 * (PROJECT.md section queries: mode + Strategy Plan lifecycle).
 *
 * Rocket capability pack (issue #25): `project` command family cutover from
 * the hardcoded `case 'project':` arm in gsd-tools.cjs (previously carried as
 * a FORK:strategy patch block) to the ADR-959 capability dispatch path:
 *   default → dispatchCapabilityCommand → require(project-command-router.cjs)
 *   → routeProjectCommand. The family is registered by
 *   capabilities/strategy/capability.json.
 *
 * The family name stays `project` (67 call sites across fork workflows/agents;
 * locked design decision) — a tripwire test in
 * tests/strategy-config-and-marker-contracts.test.cjs guards against upstream
 * re-introducing a hardcoded case that would shadow this router.
 *
 * Router signature: { args, cwd, raw, error } — identical to the existing
 * host/capability routers (template: src/intel-command-router.cts).
 *
 * Arg indexing (preserved exactly from the original case):
 *   args[0] = 'project'     (family — matched by dispatchCapabilityCommand)
 *   args[1] = subcommand    (mode | strategy-plan | strategy-skipped | strategy-done | strategies | exposure | guards | ci-health)
 *   args[2] = skill (strategy-skipped) | step (strategy-done)
 *
 * Subcommand roster comes from PROJECT_SUBCOMMANDS (derived from
 * PROJECT_COMMAND_ALIASES in command-aliases.cts) — kept intact so the alias
 * manifest remains the single source of truth.
 *
 * Test seams: pass `_project` to inject a mock project module. The `_`-prefix
 * follows the repo's established seam convention.
 *
 * Lazy require: project.cjs is required INSIDE the route function so it is
 * only loaded when a project command is actually dispatched.
 *
 * ADR-457 build-at-publish: TypeScript source of truth compiled to a gitignored
 * gsd-core/bin/lib/project-command-router.cjs at pack/test time.
 */

import { PROJECT_SUBCOMMANDS } from './command-aliases.cjs';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import cjsCommandRouterAdapter = require('./cjs-command-router-adapter.cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- #6879 type-only import of an export= CommonJS module
import type projectMod = require('./project.cjs');

const { routeHubCommandFamily } = cjsCommandRouterAdapter;

// ─── Types ────────────────────────────────────────────────────────────────────

/** The resolved ProjectContext (ADR-4908), typed from the module that consumes it: lint forbids importing project-context in a router. */
type ProjectCtx = Parameters<typeof projectMod.cmdProjectMode>[0];

interface ProjectModule {
  cmdProjectMode(ctx: ProjectCtx, raw: boolean): void;
  cmdProjectStrategyPlan(ctx: ProjectCtx, raw: boolean): void;
  cmdProjectStrategySkipped(ctx: ProjectCtx, skill: string | undefined, raw: boolean): void;
  cmdProjectStrategyDone(ctx: ProjectCtx, step: string | undefined, raw: boolean): void;
  cmdProjectStrategies(ctx: ProjectCtx, brief: boolean, raw: boolean): void;
  cmdProjectExposure(ctx: ProjectCtx, raw: boolean): void;
  cmdProjectCiHealth(ctx: ProjectCtx, slug: string | undefined, raw: boolean): void;
  cmdProjectGuards(ctx: ProjectCtx, files: string[], raw: boolean): void;
}

interface RouteProjectCommandOptions {
  args: string[];
  ctx: ProjectCtx;
  raw: boolean;
  error: (message: string, reason?: string) => void;
  /** Test seam: inject a mock project module. Defaults to the real module. */
  _project?: ProjectModule;
}

// ─── Router ───────────────────────────────────────────────────────────────────

function routeProjectCommand({ args, raw, error, ctx, _project }: RouteProjectCommandOptions): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
  const project: ProjectModule = _project ?? require('./project.cjs');

  routeHubCommandFamily({
    family: 'project',
    args,
    subcommands: PROJECT_SUBCOMMANDS,
    unsupported: {},
    unknownMessage: (_subcommand: string, available: string[]) => `Unknown project subcommand. Available: ${available.join(', ')}`,
    handlers: {
      'mode': () => project.cmdProjectMode(ctx, raw),
      'strategy-plan': () => project.cmdProjectStrategyPlan(ctx, raw),
      'strategy-skipped': () => project.cmdProjectStrategySkipped(ctx, args[2], raw),
      'strategy-done': () => project.cmdProjectStrategyDone(ctx, args[2], raw),
      'strategies': () => project.cmdProjectStrategies(ctx, args.includes('--brief'), raw),
      'exposure': () => project.cmdProjectExposure(ctx, raw),
      'ci-health': () => project.cmdProjectCiHealth(ctx, args[2] && !args[2].startsWith('--') ? args[2] : undefined, raw),
      'guards': () => project.cmdProjectGuards(ctx, args.slice(2).filter((a) => !a.startsWith('--')), raw),
    },
    error,
    cwd: ctx.projectRoot,
    raw,
  });
}

export = {
  routeProjectCommand,
};
