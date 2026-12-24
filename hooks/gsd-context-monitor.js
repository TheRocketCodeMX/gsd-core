#!/usr/bin/env node
// gsd-hook-version: {{GSD_VERSION}}
// Context Monitor — calm knowledge-flush nudge (@therocketcode/gsd-core).
//
// TONE CONTRACT (CI-linted by tests/feat-context-hook.test.cjs case 8):
// messages emitted by this hook must NEVER contain the words
// "CRITICAL", "URGENT", "immediately", or "STOP". This hook deliberately
// REPLACES the disabled upstream context-warning hook, whose panicked tone
// ("CONTEXT CRITICAL... STOP") derailed agents. The mechanism was never the
// problem — the tone was. Here the same mechanism carries a calm curation
// purpose: at high context usage, gently suggest a knowledge checkpoint via
// `/gsd:context flush`.
// See: docs/superpowers/specs/2026-07-18-context-lifecycle-design.md
//
// How it works:
// 1. The statusline hook writes metrics to {os.tmpdir()}/claude-ctx-{session_id}.json
// 2. This hook (PostToolUse) reads those metrics and, when used_pct crosses a
//    threshold, injects a calm flush suggestion as additionalContext.
// 3. On PreCompact, Claude Code hands this hook's stdout to the summary as instructions; the agent
//    gets no turn (#138). So it says what the summary must keep. Other hosts keep the old reminder.
// 3b. On SessionStart (Claude Code) after a compaction it tells the agent to reread its state, and
//    on any start it reports a memory backup that failed or is overdue. Otherwise it is silent.
// 4. Stop / SubagentStop are silent. A subagent (an input carrying agent_id,
//    #6360) is silent on every event and touches no session file.
//
// Gates: only fires when GSD is active (a STATE.md at the .planning root, in the
// active scope, or in any named project or workstream) and the context-lifecycle
// hook is enabled in the active scope's config (resolveScope below); or when `context setup` (#143) turned the
// reminders on for this project, which needs no .planning/.
//
// Debounce: DEBOUNCE_CALLS tool uses between warn messages to avoid spam;
// severity escalation (warn -> urge) bypasses the debounce and fires once.
// Once the handoff or knowledge files changed after a nudge, the climb is done: silent until the
// next one (a compaction, or usage falling well below the threshold, starts it).
//
// Safety: this hook must NEVER crash the session. Every fs op is guarded; any
// error results in a silent exit 0. It never spawns child processes (it never
// compiles an unbuilt runtime library: that case keeps the root-only read).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { HOOK_ON_CRASH, allow, crash } = require('./lib/hook-exit.js');
// Upstream #5759 (ported align-1.21.0): the one bounded config.json reader every hook uses,
// so a FIFO/device/oversize .planning/config.json cannot block the tool call this rides in on.
// Upstream #6032 (align-1.24.0): projectConfigPath is the hook-side owner of the layer file location.
const { readConfigFileBounded, projectConfigPath } = require('./lib/config-read.js');

// ADR-3889 / #3911: declared crash policy. This hook is advisory-only and must
// NEVER block a session — a crash is a silent PASS (exit 0), exactly the
// pre-#3911 behaviour, now declared instead of implied by a bare exit.
const ON_CRASH = HOOK_ON_CRASH.ALLOW;

const STALE_SECONDS = 60;    // ignore metrics older than 60s
const DEBOUNCE_CALLS = 5;    // min tool uses between warn messages

// Config defaults (overridable via .planning/config.json context_lifecycle.*).
const DEFAULTS = { enabled: true, warnPct: 90, urgePct: 95, backupStatusFile: null, backupMaxAgeHours: 24 };
const AUTOPAUSE_LEAD_PCT = 5;   // with autopause on, nudge this far before its threshold
const CLIMB_RESET_PCT = 10;     // usage this far below the threshold means a new climb

// matrix1230-A K1: the active planning scope, resolved by upstream's own owners
// (planning-workspace: GSD_PROJECT, then GSD_WORKSTREAM or the session/shared
// workstream pointer, read with the non-mutating peek) — the scope config-get
// answers for. A flat project (no GSD_PROJECT, no GSD_WORKSTREAM, no
// .planning/workstreams/) never loads the library. An unbuilt library (raw
// plugin or git checkout) is never compiled from here; any failure → the root.
function resolveScope(cwd) {
  const root = { dir: path.join(cwd, '.planning'), ws: null, pw: null, ctx: null };
  const project = (process.env.GSD_PROJECT || '').trim();
  const wsEnv = (process.env.GSD_WORKSTREAM || '').trim();
  if (!project && !wsEnv && !fs.existsSync(path.join(cwd, '.planning', 'workstreams'))) return root;
  try {
    const seam = require('../gsd-core/bin/ensure-runtime-build.cjs');
    if (!seam.isBuilt(path.join(__dirname, '..', 'gsd-core', 'bin', 'lib'))) return root;
    seam.ensureRuntimeBuild();   // the build seam's fast path: the library is built (checked above)
    const pw = require('../gsd-core/bin/lib/planning-workspace.cjs');
    // Upstream #6879 (align-1.25.0): the workspace readers take the resolved ProjectContext, never a path string.
    const { resolveProjectContext } = require('../gsd-core/bin/lib/project-context.cjs');
    const ctx = resolveProjectContext(cwd, { explicit: cwd });
    const ws = wsEnv || pw.peekActiveWorkstream(ctx) || null;
    return { dir: pw.planningDir(ctx, ws), ws, pw, ctx };
  } catch {
    return root;
  }
}

// matrix1230-A K7: a repo whose projects are all named (.planning/<name>/) or
// all workstreams has no root STATE.md; it is still a GSD project.
function gsdActive(cwd, scope) {
  const planning = path.join(cwd, '.planning');
  if (fs.existsSync(path.join(planning, 'STATE.md')) || fs.existsSync(path.join(scope.dir, 'STATE.md'))) return true;
  let entries;
  try { entries = fs.readdirSync(planning, { withFileTypes: true }).slice(0, 256); } catch { return false; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const sub = path.join(planning, e.name);
    if (e.name !== 'workstreams') { if (fs.existsSync(path.join(sub, 'STATE.md'))) return true; continue; }
    try {
      if (fs.readdirSync(sub, { withFileTypes: true }).slice(0, 256)
        .some((w) => w.isDirectory() && fs.existsSync(path.join(sub, w.name, 'STATE.md')))) return true;
    } catch { /* unreadable → not this one */ }
  }
  return false;
}

// Read context-lifecycle hook config. Keys may be flat
// ("context_lifecycle.hook_enabled") or nested (context_lifecycle: {...}); read
// both defensively. Outside a named project or workstream: {cwd}/.planning/config.json,
// flat over nested. In one: upstream's scoped ladder (readScopedConfigValue,
// the value config-get reports: the scope's own key, else the root's under a
// workstream only), nested over flat. Any error (absent file, bad JSON) → defaults.
function readConfig(cwd, scope) {
  try {
    let get;
    let hooksWarnings;
    if (scope && scope.pw) {
      const read = (keyPath) => {
        const r = scope.pw.readScopedConfigValue(scope.ctx, keyPath, scope.ws);
        return r.present ? r.value : undefined;
      };
      get = (flatKey, nestedKey) => {
        const nestedValue = read(['context_lifecycle', nestedKey]);
        return nestedValue !== undefined ? nestedValue : read([flatKey]);
      };
      hooksWarnings = () => read(['hooks', 'context_warnings']);
    } else {
      const configPath = projectConfigPath(cwd);
      const raw = JSON.parse(readConfigFileBounded(configPath, { required: true }));
      const nested = (raw && typeof raw.context_lifecycle === 'object') ? raw.context_lifecycle : {};
      get = (flatKey, nestedKey) => {
        if (raw && raw[flatKey] !== undefined) return raw[flatKey];
        if (nested[nestedKey] !== undefined) return nested[nestedKey];
        return undefined;
      };
      hooksWarnings = () => (raw && raw.hooks && typeof raw.hooks === 'object' && raw.hooks.context_warnings !== undefined
        ? raw.hooks.context_warnings : raw && raw['hooks.context_warnings']);
    }
    // Master switch: context_lifecycle.enabled silences EVERYTHING when false.
    // The hook fires only when master AND hook_enabled are both on (both default true).
    // matrix1240-A D1: upstream's hooks.context_warnings: false (its monitor's off switch) silences it too.
    const master = get('context_lifecycle.enabled', 'enabled');
    const hookEnabled = get('context_lifecycle.hook_enabled', 'hook_enabled');
    const masterOn = (master === undefined) ? DEFAULTS.enabled : Boolean(master);
    const hookOn = (hookEnabled === undefined) ? DEFAULTS.enabled : Boolean(hookEnabled);
    const warn = get('context_lifecycle.hook_warn_pct', 'hook_warn_pct');
    const urge = get('context_lifecycle.hook_urge_pct', 'hook_urge_pct');
    const backupFile = get('context_lifecycle.backup_status_file', 'backup_status_file');
    const backupAge = get('context_lifecycle.backup_max_age_hours', 'backup_max_age_hours');
    return {
      backupStatusFile: (typeof backupFile === 'string' && backupFile.trim() !== '') ? backupFile.trim() : null,
      backupMaxAgeHours: (typeof backupAge === 'number' && backupAge > 0) ? backupAge : DEFAULTS.backupMaxAgeHours,
      enabled: masterOn && hookOn && hooksWarnings() !== false,
      warnPct: (typeof warn === 'number') ? warn : DEFAULTS.warnPct,
      urgePct: (typeof urge === 'number') ? urge : DEFAULTS.urgePct,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function warnMessage(usedPct, hasBackup) {
  return `Context is ${usedPct}% used. Good moment for a knowledge checkpoint: run /gsd:context flush — ` +
    'update your own memory notes and MASTER-CONTEXT.md (supersede stale entries), enrich the current phase ' +
    'capsule, and refresh the handoff: position in STATE.md, open actions, next step.' +
    `${hasBackup ? ' Then run the memory backup.' : ''} Then carry on.`;
}

function urgeMessage(usedPct, hasBackup) {
  return `${warnMessage(usedPct, hasBackup)} If you haven't flushed yet this session, do it now — ` +
    `knowledge not written down will not survive compaction.`;
}

const PRECOMPACT_MESSAGE =
  'Compaction is coming. Final knowledge flush: append unsaved decisions and ' +
  'discoveries to the current phase capsule and MASTER-CONTEXT.md (run /gsd:context flush). ' +
  'After compaction, the first act is re-anchoring: read MASTER-CONTEXT.md + the phase ' +
  'capsule + the last SUMMARY, then run gsd-tools context verify.';

// #138: Claude Code passes PreCompact stdout to the summary as instructions, so this speaks to the summary.
const SUMMARY_INSTRUCTIONS =
  'In the summary, always keep: decisions taken and the reason for each; what the user approved or rejected, in ' +
  'their words; open actions and anything still running; the exact next step; and the paths of files being worked ' +
  'on. Mark what was verified and what was only assumed.';

const REREAD_MESSAGE =
  'The conversation was just compacted. Before continuing, reread your state: MASTER-CONTEXT.md, the active phase ' +
  'capsule, the last SUMMARY and STATE.md, and your memory index if you keep one. Then run gsd-tools context verify, ' +
  're-check anything that may have changed since, and carry on from the recorded next step.';

// The newest change to what a flush writes: STATE.md, MASTER-CONTEXT.md, handoffs, phase capsules, and the
// agent's own memory folder (Claude Code keeps it beside the transcript). Names and times only, bounded.
function newestKnowledgeChange(cwd, scope, transcriptPath) {
  const root = path.join(cwd, '.planning');
  let newest = 0;
  const see = (file) => { try { const t = fs.statSync(file).mtimeMs; if (t > newest) newest = t; } catch { /* absent */ } };
  const list = (dir) => { try { return fs.readdirSync(dir).slice(0, 512); } catch { return []; } };
  for (const dir of new Set([root, scope.dir])) {
    for (const name of list(dir)) if (/^(STATE|MASTER-CONTEXT)\.md$|^HANDOFF.*\.json$|^\.continue-here.*\.md$/.test(name)) see(path.join(dir, name));
    for (const phase of list(path.join(dir, 'phases'))) {
      for (const name of list(path.join(dir, 'phases', phase))) if (/CONTEXT\.md$/.test(name)) see(path.join(dir, 'phases', phase, name));
    }
  }
  if (typeof transcriptPath === 'string' && path.isAbsolute(transcriptPath)) {
    const memory = path.join(path.dirname(transcriptPath), 'memory');
    for (const name of list(memory)) if (name.endsWith('.md')) see(path.join(memory, name));
  }
  return newest;
}

// With autopause on, its Stop hook asks for the pause at its own threshold; knowledge is saved before that.
function effectiveWarnPct(cwd, warnPct) {
  try {
    const autopause = require('./lib/autopause-shared.js').autopauseConfig({ cwd });
    if (autopause.enabled === true) return Math.min(warnPct, Math.max(1, autopause.threshold_used_pct - AUTOPAUSE_LEAD_PCT));
  } catch { /* unreadable → the plain threshold */ }
  return warnPct;
}

// The status file is data from outside this hook: only two dates are read from it, and only parsed dates are printed.
function backupWarning(cwd, cfg) {
  if (!cfg.backupStatusFile) return null;
  const file = path.resolve(cwd, cfg.backupStatusFile.replace(/^~(?=[\\/]|$)/, os.homedir()));
  const status = require('./lib/autopause-shared.js').readSmallJson(file);
  const time = (value) => { const t = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(t) ? t : null; };
  const success = status && time(status.last_success);
  const failure = status && time(status.last_error);
  const at = (t) => `${new Date(t).toISOString().slice(0, 16)}Z`;
  const ask = ' Tell the user, and check the backup before relying on it.';
  if (failure && (!success || failure > success)) return `The memory backup failed at ${at(failure)}${success ? ` (last good one: ${at(success)})` : ''}.${ask}`;
  if (!success) return `No successful memory backup is recorded.${ask}`;
  if (Date.now() - success > cfg.backupMaxAgeHours * 3600 * 1000) return `The last memory backup is from ${at(success)}, older than expected.${ask}`;
  return null;
}

// #143: a project without `.planning/` can opt in through `gsd-tools context setup`, which records the choice beside the
// transcripts. Bounded read; anything unexpected counts as "not set up".
function knowledgeSetup(transcriptPath) {
  if (typeof transcriptPath !== 'string' || !path.isAbsolute(transcriptPath)) return null;
  try {
    const setup = require('./lib/autopause-shared.js').readSmallJson(path.join(path.dirname(transcriptPath), 'gsd-context.json'));
    return setup && setup.version === 1 ? setup : null;
  } catch { return null; }
}

const NOTES_REREAD_MESSAGE =
  'The conversation was just compacted. Before continuing, reread your memory index and the note on the current state, ' +
  're-check anything that may have changed since, and carry on from the recorded next step.';

function notesNudge(usedPct) {
  return `Context is ${usedPct}% used. Good moment to save what this conversation knows: update your memory notes ` +
    '(decisions and approvals, the current state, the next step, and the index). Knowledge not written down will not survive compaction.';
}

let input = '';
// Timeout guard: if stdin never closes (pipe issues on Windows/Git Bash), exit
// silently rather than hang until Claude Code kills the process. See #775.
const stdinTimeout = setTimeout(() => allow(undefined), 3000);
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('error', () => {
  clearTimeout(stdinTimeout);
  allow(undefined);
});
process.stdin.on('end', () => {
  clearTimeout(stdinTimeout);
  try {
    const data = JSON.parse(input);
    const event = data.hook_event_name;
    const cwd = data.cwd || process.cwd();

    // Upstream #6360 (ported align-1.23.0): a subagent's hook input carries the
    // PARENT's session_id plus a non-empty agent_id. Every path below is keyed on
    // session_id (bridge metrics, debounce file) or speaks to the main session
    // (the PreCompact flush reminder), so a subagent exits here, on every event,
    // before any of them is read or written. A top-level `claude --agent`
    // session (agent_type only, no agent_id) is monitored as before.
    if (typeof data.agent_id === 'string' && data.agent_id !== '') return;

    // Stop / SubagentStart / SubagentStop → nothing to say.
    if (event === 'Stop' || event === 'SubagentStart' || event === 'SubagentStop') return;

    // GSD-active gate: no STATE.md in any planning scope under cwd → stay silent (all events).
    const scope = resolveScope(cwd);
    const active = gsdActive(cwd, scope);
    const setup = knowledgeSetup(data.transcript_path);
    if (!active && !(setup && setup.reminders === true)) return;

    const cfg = readConfig(cwd, scope);
    if (!cfg.enabled) return;
    if (!cfg.backupStatusFile && setup && setup.backup && typeof setup.backup.status_file === 'string') cfg.backupStatusFile = setup.backup.status_file;

    // PreCompact always emits (regardless of metrics/thresholds). CLAUDE_PROJECT_DIR is set by Claude Code for its hooks.
    if (event === 'PreCompact') {
      if (process.env.CLAUDE_PROJECT_DIR) process.stdout.write(SUMMARY_INSTRUCTIONS);
      else emit(PRECOMPACT_MESSAGE, event);
      return;
    }

    if (event === 'SessionStart') {
      const compacted = data.source === 'compact';
      if (compacted && data.session_id) {
        try { fs.unlinkSync(path.join(os.tmpdir(), `claude-ctx-${data.session_id}-warned.json`)); } catch { /* none */ }
      }
      let backup = null;
      try { backup = backupWarning(cwd, cfg); } catch { /* unreadable → nothing to report */ }
      const parts = [compacted ? (active ? REREAD_MESSAGE : NOTES_REREAD_MESSAGE) : null, backup].filter(Boolean);
      if (parts.length > 0) emit(parts.join('\n\n'), event);
      return;
    }

    // #2289-adapted (upstream 1.9.0): the hookSpecificOutput.additionalContext
    // envelope is only a valid output shape for the context-injection events.
    // Metrics-driven nudges emit only for PostToolUse / AfterTool; a missing
    // event name keeps the fork's test-pinned PostToolUse fallback. Any other
    // named lifecycle event (however this hook gets wired on a given host)
    // exits 0 silently. PreCompact keeps its dedicated always-emit branch
    // above — the fork's flush contract pins it.
    if (event && event !== 'PostToolUse' && event !== 'AfterTool') return;

    // Metrics-driven path (PostToolUse / AfterTool) needs a session id.
    const sessionId = data.session_id;
    if (!sessionId) return;

    const tmpDir = os.tmpdir();
    const metricsPath = path.join(tmpDir, `claude-ctx-${sessionId}.json`);

    // No metrics file → fresh session or no statusline bridge; stay silent.
    if (!fs.existsSync(metricsPath)) return;

    const metrics = JSON.parse(fs.readFileSync(metricsPath, 'utf8'));
    const now = Math.floor(Date.now() / 1000);

    // Ignore stale metrics.
    if (metrics.timestamp && (now - metrics.timestamp) > STALE_SECONDS) return;

    const usedPct = metrics.used_pct;
    if (typeof usedPct !== 'number') return;

    // Below the warn threshold → nothing to suggest. Well below it, the next climb starts afresh.
    const warnPct = effectiveWarnPct(cwd, cfg.warnPct);
    if (usedPct < warnPct) {
      if (usedPct < warnPct - CLIMB_RESET_PCT) {
        try { fs.unlinkSync(path.join(tmpDir, `claude-ctx-${sessionId}-warned.json`)); } catch { /* none */ }
      }
      return;
    }

    const currentLevel = (usedPct >= cfg.urgePct) ? 'urge' : 'warn';

    // Debounce state.
    const warnPath = path.join(tmpDir, `claude-ctx-${sessionId}-warned.json`);
    let warnData = { callsSinceWarn: 0, lastLevel: null };
    let firstWarn = true;
    if (fs.existsSync(warnPath)) {
      try {
        warnData = JSON.parse(fs.readFileSync(warnPath, 'utf8'));
        firstWarn = false;
      } catch {
        // Corrupted state → treat as fresh.
      }
    }
    warnData.callsSinceWarn = (warnData.callsSinceWarn || 0) + 1;

    // Knowledge was saved after the last nudge of this climb: nothing more to ask for.
    if (!firstWarn && warnData.lastNudgeAt > 0 && newestKnowledgeChange(cwd, scope, data.transcript_path) > warnData.lastNudgeAt) {
      try { fs.writeFileSync(warnPath, JSON.stringify(warnData)); } catch { /* ignore */ }
      return;
    }

    // Escalation (warn -> urge) bypasses the debounce and fires once.
    const escalated = currentLevel === 'urge' && warnData.lastLevel === 'warn';

    if (!firstWarn && warnData.callsSinceWarn < DEBOUNCE_CALLS && !escalated) {
      // Still debouncing — persist the counter, emit nothing.
      try { fs.writeFileSync(warnPath, JSON.stringify(warnData)); } catch { /* ignore */ }
      return;
    }

    // Fire: reset debounce counter and record the level.
    warnData.callsSinceWarn = 0;
    warnData.lastLevel = currentLevel;
    warnData.lastNudgeAt = Date.now();
    try { fs.writeFileSync(warnPath, JSON.stringify(warnData)); } catch { /* ignore */ }

    const message = !active ? notesNudge(usedPct) : currentLevel === 'urge' ? urgeMessage(usedPct, cfg.backupStatusFile !== null) : warnMessage(usedPct, cfg.backupStatusFile !== null);
    emit(message, event);
  } catch {
    // Silent fail — a hook must never block or crash the session. Declared
    // policy (ADR-3889 / #3911): ALLOW → exit 0 with no payload.
    crash(ON_CRASH, undefined);
  }
});

// Write the single permitted stdout payload. Nothing else is ever printed.
// Natural process exit flushes stdout; we never call process.exit after writing.
function emit(message, event) {
  const output = {
    hookSpecificOutput: {
      hookEventName: event || 'PostToolUse',
      additionalContext: message,
    },
  };
  process.stdout.write(JSON.stringify(output));
}
