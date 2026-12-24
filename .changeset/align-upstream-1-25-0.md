---
type: Changed
pr: 132
---

**The fork is realigned onto upstream open-gsd v1.25.0.** That is 133 upstream commits, merged with 279 conflicts resolved (most of them one launcher line embedded in every workflow). It is the thirteenth merge-anchored realignment.

What v1.25.0 brings, and what the fork does about each:

- **Autopause (#4846), off by default and for Claude Code only.** With `autopause.enabled`, a Stop hook asks the session to pause at a context threshold, and a `SessionStart(clear)` hook claims the handoff after `/clear`. `/gsd-autopause` operates it. The fork's calm context monitor keeps its knowledge-flush nudge and does not change its text under autopause.
- **Every library function takes the resolved project context;** the string-root form is gone. The fork's `project`, `grounding` and `context` verbs, the grounding gate, the context monitor and the grounding refresh hook pass it.
- **The post-merge gate installs dependencies first when a wave changed a lockfile (#6511).** If that install fails, upstream skips the build and test gates; the fork then records no test result, so the wave's plans stay in progress.
- **`/gsd-quick-batch` writes `BATCH.json` schema 2;** schema 1 files still load.
- **`git.commit_timeout_ms` (#5231)** sets the commit bound for slow pre-commit hooks. **WebRouter** is an opt-in research provider.
- **Fixes carried from upstream** include: `/gsd-code-review` refuses when its flags fail to parse, and reads the documented `--files a,b` and `--depth deep` forms (#6235, #6240); the secret-read guard reads the command run by GNU `parallel` and `sem` and denies `BASH_ENV=<protected file>`; planning one phase while another executes no longer moves the current phase.

Fork-side changes in this realignment:

- The suite-metrics and certification-evidence sentence left `execute-plan`; the summary template already carries both rules. Planner, `verify-work` and `cicd-strategy` carry shorter fork wording to stay under the size caps. The rules are unchanged.
- The fork's own hook-table and timeout-count patches are retired: upstream now ships the same behaviour.
- The Node.js floor stays `>=22.0.0`.
