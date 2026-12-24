# Context Monitor — calm knowledge-flush nudge

> **In this fork the `gsd-context-monitor.js` hook is revived with a new purpose.**
> Upstream shipped it as a panicked context-limit warner; this fork replaced it
> with a **calm knowledge-flush nudge**. Same mechanism, opposite tone: at high
> context usage it gently suggests a knowledge checkpoint (`/gsd-context flush`)
> so durable knowledge is written down before compaction — it never nags the
> user about the context window itself.

## What it does now

The hook is part of the [`context` capability](../gsd-core/references/context-lifecycle.md) — the knowledge lifecycle. It fires on `PostToolUse` (metrics-driven), `PreCompact` and, on Claude Code, `SessionStart`, and only in the **main session**:

- The statusline hook writes context metrics to `{os.tmpdir()}/claude-ctx-{session_id}.json`.
- On `PostToolUse` this hook reads those metrics and, when `used_pct` crosses a threshold, injects one calm flush suggestion as `additionalContext`.
- Once the handoff, `MASTER-CONTEXT.md`, a phase capsule or the agent's own memory notes change after a nudge, it stays silent for the rest of that climb.
- On `PreCompact`, Claude Code uses a hook's output as instructions for the summary, and the agent gets no turn ([hooks reference](https://code.claude.com/docs/en/hooks), checked 2026-12-24). So the hook tells the summary what to keep: decisions and their reasons, what the user approved or rejected, open actions, the next step, file paths. Other hosts keep the earlier reminder.
- On `SessionStart` after a compaction it asks the agent to reread its state before continuing. On any start it reports a memory backup that failed or is overdue, if `context_lifecycle.backup_status_file` is set. Otherwise it says nothing.
- `Stop` / `SubagentStop` are silent. Subagents are silent on every event, including `PreCompact` — the nudge is main-session-only. In Claude Code a subagent's hook input carries the **parent's** `session_id`, so the only reading the hook could find is the parent's; an input whose `agent_id` is a non-empty string therefore exits before it reads the bridge or reads or writes the debounce file (upstream #6360). A top-level `claude --agent` session (`agent_type` only) is monitored as before.

### Thresholds and debounce

| `used_pct` | Level | Behavior |
|---|---|---|
| `< hook_warn_pct` (default **90**) | Normal | No message |
| `≥ hook_warn_pct` (default **90**) | warn | One calm flush suggestion |
| `≥ hook_urge_pct` (default **95**) | urge | A single firmer repeat |

Debounce: `DEBOUNCE_CALLS` (5) tool uses between repeated warnings. A `warn → urge` escalation bypasses the debounce and fires once.

`used_pct` is read from the statusline bridge file as written. Since upstream #4985 the statusline puts it on the auto-compact scale (a percentage of the point where Claude Code auto-compacts, or of the model window when auto-compact is off), so 90/95 mean "close to compaction", which is the moment a knowledge flush is worth suggesting. The statusline takes that point from the auto-compact window (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`, read the way Claude Code reads it: plain or grouped digits, or a case-insensitive `k` or `M` suffix, so `500k` is 500,000 and `1.5M` is 1,500,000, clamped to 100k–1M, upstream #6131; else the `/autocompact` setting, else the model window), so a suffixed window no longer makes these warnings fire early.

### The thresholds are defaults

90 and 95 are defaults, not fixed points: how close to compaction a flush is still useful depends on the window and on the phase, so both are overridable per scope with `context_lifecycle.hook_warn_pct` and `context_lifecycle.hook_urge_pct` (and the nudge can be switched off with `context_lifecycle.hook_enabled` or upstream's `hooks.context_warnings: false`). To change them, follow [How to tune the context monitor](how-to/tune-the-context-monitor.md). Upstream's `hooks.context_warning_threshold` / `hooks.context_critical_threshold` (#4285) stay registered and accepted by `config-set`, but this hook does **not** read them: they are percentages *remaining* that drive upstream's warner, and mapping them onto the calm `used_pct` thresholds would change what an existing value means.

## Tone contract (CI-linted)

`tests/feat-context-hook.test.cjs` asserts the messages this hook emits **never** contain "CRITICAL", "URGENT", "immediately", or "STOP". The mechanism was never the problem — the upstream *tone* ("CONTEXT CRITICAL… STOP") derailed agents. The calm curation purpose is the whole point: a knowledge checkpoint, not an emergency save.

## Backup status file

GSD does not run a memory backup. If you have one, let it write this file after each run, and point `context_lifecycle.backup_status_file` at it:

```json
{ "last_success": "2026-01-31T08:00:00Z", "last_error": "2026-01-30T08:00:00Z" }
```

Only the two dates are read, and only dates are ever shown to the agent.

## Gates and safety

- **GSD-active gate:** fires only when a `STATE.md` exists under the cwd's `.planning/`: at its root, in the active scope, or in any named project (`.planning/<name>/`) or workstream (`.planning/workstreams/<name>/`), so a repo whose projects are all named or all workstreams is covered.
- **Enable gate and thresholds:** read from the active scope's config, the value `config-get` reports. The scope is resolved with upstream's own owner (`planning-workspace`): `GSD_PROJECT`, then `GSD_WORKSTREAM` or the workstream pointer as gsd-tools resolves it from the hook's own environment. A workstream config inherits a key it does not set from the root config; a named project does not (as `config-get`). A flat project (none of those, no `.planning/workstreams/`) reads `.planning/config.json` without loading the library.
- Every fs op is guarded; any error → silent exit 0. The hook never crashes the session and never spawns child processes: when the runtime library is not built (a raw plugin or git checkout) it does not compile it and reads only `.planning/config.json`. A 3s stdin timeout guards against pipe hangs (#775).

## Supported hosts (#4840)

On Claude Code the nudge ships as this hook: the metrics-driven `PostToolUse` suggestion plus the PreCompact reminder. Since upstream #4840 the tool-event registration is made only on hosts that install the statusline bridge writer. A host that declares `context-warnings` unsupported in its capability descriptor (Antigravity among them) gets no `PostToolUse` registration, because nothing would write the metrics file, and keeps the PreCompact reminder where it declares that event. On other runtimes there is no hook — run `/gsd-context flush` manually at a natural break; the re-anchor procedure is carried as ambient practice in the generated instruction files. The *practice* is identical everywhere; only the delivery differs.

---

## Related

- [Context Lifecycle reference](../gsd-core/references/context-lifecycle.md)
- [Architecture](ARCHITECTURE.md)
- [How to tune the context monitor](how-to/tune-the-context-monitor.md)
- [Configuration](CONFIGURATION.md)
- [docs index](README.md)
