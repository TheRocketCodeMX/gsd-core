# How to tune the context monitor

**Goal:** Make the calm context monitor suggest a knowledge flush earlier or later than its defaults of 90% (warn) and 95% (urge) context used, or switch the nudge off.

**Prerequisites:** The context monitor hook is installed for your runtime. Only Claude Code registers its metrics-driven `PostToolUse` nudge (see [Supported hosts](../context-monitor.md#supported-hosts-4840)). On a runtime without it the keys below are inert: `config-set` still stores them, but no hook reads them, so storing a value is not evidence that a threshold moved. For what the monitor does and why it is calm, see [Context Monitor](../context-monitor.md).

---

## Step 1: Choose the values

Three keys in the `context_lifecycle` slice control the nudge. The two thresholds are percentages of context **used** on the auto-compact scale, so a *smaller* number fires *earlier*:

| Key | Default | Meaning |
|-----|---------|---------|
| `context_lifecycle.hook_enabled` | `true` | `false` silences the flush messages (the PreCompact reminder included) |
| `context_lifecycle.hook_warn_pct` | `90` | At or above this, one calm flush suggestion |
| `context_lifecycle.hook_urge_pct` | `95` | At or above this, a single firmer repeat |
| `context_lifecycle.backup_status_file` | none | A failed or overdue memory backup is reported at session start |
| `context_lifecycle.backup_max_age_hours` | `24` | How old the last good backup may be |

`context_lifecycle.enabled` is the master switch of the whole context capability: `false` silences the hook too. So does upstream's off switch `hooks.context_warnings: false`, read from the same scope. A non-numeric threshold falls back to its default.

Upstream's `hooks.context_warning_threshold` and `hooks.context_critical_threshold` do not move these points: they are percentages *remaining* for upstream's warner, which this fork's hook replaces.

---

## Step 2: Set them in the scope you work in

Use `config-set` from the scope whose sessions you want to tune:

```bash
gsd-tools config-set context_lifecycle.hook_warn_pct 85
gsd-tools config-set context_lifecycle.hook_urge_pct 92
```

The hook reads the same scope `config-get` reports. With `GSD_PROJECT` set it reads that project's config. With `GSD_WORKSTREAM` set, or a workstream pointer active, it reads the workstream's config and falls back to the root config for a key the workstream does not set. A flat project reads `.planning/config.json`. A session-scoped workstream pointer is found only through a session key in the hook process's own environment (`CLAUDE_CODE_SESSION_ID`, `GSD_SESSION_KEY` or another key the workstream resolver reads), never through the hook input's `session_id`; when the runtime does not export one to hooks, the hook reads the shared pointer or the root config while `config-get` in the session's shell may report the workstream's value.

Do not edit the constants in `gsd-context-monitor.js` instead. The file is in the managed-hooks registry, so the next install re-stages it and the edit is gone without a warning. A config key survives by construction.

---

## Step 3: Check what the hook will read

```bash
gsd-tools config-get context_lifecycle.hook_warn_pct
```

Run it with the same `GSD_PROJECT` / `GSD_WORKSTREAM` environment your session has. The value it prints is the value the hook uses. When the runtime library is not built (a raw plugin or git checkout), the hook reads only `.planning/config.json`, so set the keys there in that case.

---

## Related

- [Context Monitor](../context-monitor.md): what the hook does, its gates and its tone contract
- [Configuration](../CONFIGURATION.md): the `context_lifecycle.*` keys
