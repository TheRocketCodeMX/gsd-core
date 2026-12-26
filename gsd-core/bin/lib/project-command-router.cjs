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
const command_aliases_cjs_1 = require("./command-aliases.cjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cjsCommandRouterAdapter = require("./cjs-command-router-adapter.cjs");
const { routeHubCommandFamily } = cjsCommandRouterAdapter;
// ─── Router ───────────────────────────────────────────────────────────────────
function routeProjectCommand({ args, raw, error, ctx, _project }) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
    const project = _project ?? require('./project.cjs');
    routeHubCommandFamily({
        family: 'project',
        args,
        subcommands: command_aliases_cjs_1.PROJECT_SUBCOMMANDS,
        unsupported: {},
        unknownMessage: (_subcommand, available) => `Unknown project subcommand. Available: ${available.join(', ')}`,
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
module.exports = {
    routeProjectCommand,
};
