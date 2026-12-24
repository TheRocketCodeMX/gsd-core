@~/.claude/gsd-core/references/response-language-directive.md

<purpose>
Create — or bring current — the project ROADMAP.md, then hand off to the build loop. This is the single owner of the `gsd-roadmapper` spawn: `new-project` and `new-milestone` used to copy-paste that spawn inline; both now funnel here so the roadmap is generated **once, at the strategy-chain → build-loop transition**, born fully-informed against every strategy artifact that already exists (instead of coarse-then-patched before the chain runs).

This is the runtime procedure behind `/gsd:roadmap`. It is **idempotent** and safe to invoke more than once on the same transition:
- **create** — no ROADMAP.md yet → derive phases from requirements.
- **elaborate** — ROADMAP.md exists, unmarked, and strategy artifacts now exist → detail near-horizon phases against the locked decisions (mirrors plan-phase §1.6).
- **extend** — a new milestone's requirements exist on top of an existing ROADMAP.md → append this milestone's phases (continue or reset numbering), preserving prior phases.
- **current** — ROADMAP.md already carries the elaboration marker → nothing to do (interactive: offer a re-elaborate; auto: pass straight through to the build loop).

The `gsd-roadmapper` **agent** (elaborate-mode / milestone-numbering spec) and the plan-phase §1.6 elaboration gate are the source of truth for HOW the roadmap is shaped — this skill only *dispatches* the roadmapper in the right mode and routes onward. It never re-implements the roadmapper's logic.
</purpose>

<available_agent_types>
Valid GSD subagent types (use the exact name — do not fall back to 'general-purpose'):
- gsd-roadmapper — Creates/elaborates/extends phased execution roadmaps
</available_agent_types>

<required_reading>
- @$HOME/.claude/gsd-core/references/ui-brand.md — display conventions
</required_reading>

**TEXT_MODE fallback (issue #2012):** `AskUserQuestion` is Claude Code-only. Set `TEXT_MODE=true` if `--text` is present in `$ARGUMENTS` OR `text_mode` from config is true. When `TEXT_MODE` is active, replace every `AskUserQuestion` call below (the re-elaborate offer, the approval gate) with a plain-text numbered list and ask the user to type their choice number.

<process>

## Step 1: Initialize

**Runtime shim (REQUIRED — copy-paste verbatim):**

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
_GSD_SHIM_NAME="gsd-tools.cjs"; _GSD_RUNTIME_ROOT="${RUNTIME_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"; GSD_TOOLS="${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}"; _gsd_at() { for _p; do if [ -f "$_p" ]; then GSD_TOOLS="$_p"; return 0; fi; done; return 1; }; _gsd_main() { _G="$(git -C "$_GSD_RUNTIME_ROOT" worktree list --porcelain 2>/dev/null | LC_ALL=C sed -n '1s/^worktree //p')"; [ -n "$_G" ] || return 1; for _h in "" /.claude /.codex; do _gsd_at "$_G$_h/gsd-core/bin/$_GSD_SHIM_NAME" && return 0; done; return 1; }; _gsd_id_ok() { case "$("$1" runtime-identity --raw 2>/dev/null || true)" in '{"packageName":"@therocketcode/gsd-core"'*'}') return 0;; *) return 1;; esac; }; _gsd_homes() { set -- "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" "${ANTIGRAVITY_CONFIG_DIR:-$HOME/.gemini/antigravity}" "$HOME/.gemini/antigravity-ide" "$HOME/.gemini/antigravity-cli" "${AUGMENT_CONFIG_DIR:-$HOME/.augment}" "${CLINE_CONFIG_DIR:-$HOME/.cline}" "${CODEBUDDY_CONFIG_DIR:-$HOME/.codebuddy}" "${CODEX_HOME:-$HOME/.codex}" "${COPILOT_CONFIG_DIR:-${COPILOT_HOME:-$HOME/.copilot}}" "${CURSOR_CONFIG_DIR:-$HOME/.cursor}" "${HERMES_HOME:-$HOME/.hermes}" "${KILO_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/kilo}" "${KIMI_CONFIG_DIR:-$HOME/.config/agents}" "$HOME/.agents" "${KIMI_CODE_HOME:-$HOME/.kimi-code}" "${OPENCODE_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode}" "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}" "${QWEN_CONFIG_DIR:-$HOME/.qwen}" "${TRAE_CONFIG_DIR:-$HOME/.trae}" "${WINDSURF_CONFIG_DIR:-$HOME/.codeium/windsurf}" "${ZCODE_CONFIG_DIR:-$HOME/.zcode}" "${GROK_AGENTS_HOME:-$HOME/.agents}"; for _h; do _gsd_at "$_h/gsd-core/bin/${_GSD_SHIM_NAME}" && return 0; done; return 1; }; if _gsd_at "${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.claude/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.codex/gsd-core/bin/${_GSD_SHIM_NAME}" || _gsd_main; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif _gsd_homes; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif unset -f gsd_run; _G="$(command -v gsd_run)"; [ -n "$_G" ] && _gsd_id_ok "$_G"; then GSD_TOOLS="$_G"; gsd_run() { "$GSD_TOOLS" "$@"; }; else echo "ERROR: gsd-tools.cjs not found at $GSD_TOOLS and no identity-proving gsd_run is on PATH. Run: npx -y @therocketcode/gsd-core@latest --claude --local" >&2; exit 1; fi; GSD_IDENTITY_STATUS=unverified; _gsd_id_ok gsd_run && GSD_IDENTITY_STATUS=ok; export GSD_IDENTITY_STATUS; [ "$GSD_IDENTITY_STATUS" = ok ] || echo "WARNING: \"$GSD_TOOLS\" did not prove it is @therocketcode/gsd-core - it is either a different package or an @therocketcode/gsd-core older than the runtime-identity verb. See docs/how-to/diagnose-a-foreign-gsd-tools.md" >&2; if [ -n "${CLAUDE_ENV_FILE:-}" ] && [ -n "${GSD_TOOLS:-}" ]; then printf "export PATH='%s':\"\$PATH\"\n" "${GSD_TOOLS%/*}" >> "$CLAUDE_ENV_FILE" 2>/dev/null || true; fi
# Workstream scope (#4456/#4545, references/workstream-flag.md): parse the `--ws <name>`
# this skill was started with (canonical per-fence idiom — every fence below re-parses
# it, fences are separate shells) and resolve every planning path from init.new-milestone.
# PROJECT.md is shared at the root; REQUIREMENTS/ROADMAP/STATE live under the workstream.
# No workstream → the root .planning/ files, exactly as before.
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
INIT=$(gsd_run query init.new-milestone ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null); [[ "$INIT" == @file:* ]] && INIT=$(cat "${INIT#@file:}")
_gsd_field() { node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};const v=o[process.argv[2]];process.stdout.write(v==null?'':String(v))" "$1" "$2"; }
PROJECT_PATH=$(_gsd_field "$INIT" project_path); REQUIREMENTS_PATH=$(_gsd_field "$INIT" requirements_path); ROADMAP_PATH=$(_gsd_field "$INIT" roadmap_path); STATE_PATH=$(_gsd_field "$INIT" state_path)
CONFIG_PATH=$(_gsd_field "$INIT" config_path); MILESTONES_PATH=$(_gsd_field "$INIT" milestones_path); RESEARCH_DIR=$(_gsd_field "$INIT" research_dir)
AUTO_MODE=false; case " $GSD_ARGS " in *" --auto "*|*" --autonomous "*) AUTO_MODE=true;; esac
# #74: an autonomous project (mode: yolo / workflow.auto_advance: true) must not
# stall at this boundary when invoked WITHOUT the flag — consult the consolidated
# record (chain flag OR workflow.auto_advance), the same read advance.md and the
# discuss-phase family use. Flag-only derivation left headless pods printing a
# human handoff no one is there to read.
[ "$AUTO_MODE" = true ] || AUTO_MODE=$(gsd_run query check auto-mode --pick active ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null || echo "false")
MILESTONE_MODE=false; case " $GSD_ARGS " in *" --milestone "*) MILESTONE_MODE=true;; esac
RESET_PHASES=false; case " $GSD_ARGS " in *" --reset-phase-numbers "*) RESET_PHASES=true;; esac
AGENT_SKILLS_ROADMAPPER=$(gsd_run query agent-skills gsd-roadmapper ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null)
# #3602: bind the roadmapper's model here (dynamic_routing / model_profile), never
# inherit it silently. Empty or "inherit" → omit `model=` at the spawn (#2517).
ROADMAPPER_MODEL=$(gsd_run query resolve-model gsd-roadmapper --raw ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null || true)
if [ -f "$PROJECT_PATH" ] && [ -f "$REQUIREMENTS_PATH" ]; then echo "roadmap_guard: ok"; else echo "roadmap_guard: no-project"; fi
echo "roadmap_paths: project=$PROJECT_PATH requirements=$REQUIREMENTS_PATH roadmap=$ROADMAP_PATH state=$STATE_PATH"
```

Keep the resolved values for the rest of this skill: `{project_path}`, `{requirements_path}`, `{roadmap_path}`, `{state_path}`, `{config_path}`, `{milestones_path}`, `{research_dir}` below mean these Step-1 values. `GSD_WS` (`--ws <name>` or empty) is carried to every onward dispatch and pointer below.

**Guard — no project yet.** If the fence printed `roadmap_guard: no-project` (the shared PROJECT.md or the workstream-resolved REQUIREMENTS.md is missing), there is nothing to roadmap:

```
No project to roadmap yet. Run /gsd:new-project first (it defines PROJECT.md + REQUIREMENTS.md, then routes here after the strategy chain).
```

Stop.

## Step 2: Decide the mode (idempotency guard — mirrors plan-phase §1.6)

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
INIT=$(gsd_run query init.new-milestone ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null); [[ "$INIT" == @file:* ]] && INIT=$(cat "${INIT#@file:}")
ROADMAP_PATH=$(node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};process.stdout.write(String(o.roadmap_path||''))" "$INIT")
PROJECT_PATH=$(node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};process.stdout.write(String(o.project_path||''))" "$INIT"); : "${PROJECT_PATH:?}"; PROJECT_DIR="${PROJECT_PATH%/*}"   # strategy artifacts sit next to PROJECT.md
MILESTONE_MODE=false; case " $GSD_ARGS " in *" --milestone "*) MILESTONE_MODE=true;; esac
MODE=create
if [ -f "$ROADMAP_PATH" ]; then
  if grep -q 'Elaborated against strategy' "$ROADMAP_PATH"; then
    MODE=current
  else
    MODE=elaborate   # unmarked roadmap present
    ELAB=skip
    [ -n "$( { ls -1 "${PROJECT_DIR}"/adr/*.md; } 2>/dev/null )" ] && ELAB=stale   # not a for-list glob: an unmatched one aborts the fence under zsh
    for f in SECURITY-STRATEGY.md FRONTEND-ARCHITECTURE.md TEST-STRATEGY.md INFRA-STRATEGY.md CICD-STRATEGY.md; do
      [ -e "${PROJECT_DIR}/$f" ] && { ELAB=stale; break; }   # any present → roadmap may predate it
    done
    [ "$ELAB" = skip ] && MODE=current   # unmarked but no strategy artifacts → treat as current (coarse is intentional)
  fi
fi
# Milestone extend: a fresh milestone's requirements sit on top of an existing roadmap.
if [ "$MILESTONE_MODE" = true ] && [ -f "$ROADMAP_PATH" ]; then MODE=extend; fi
echo "roadmap_mode: $MODE"
```

**Determine the phase-template mode** (Vertical MVP vs Horizontal Layers). `new-project` persists the user's Step-7.5 choice as a `<!-- roadmap-mode: ... -->` marker in PROJECT.md so the deferred roadmap honors it (PROJECT.md is shared, so the root path is `{project_path}` in every mode):

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
# Fences are separate shells: Step 1's AUTO_MODE is gone here. Re-derive it exactly as Step 1 does.
AUTO_MODE=false; case " $GSD_ARGS " in *" --auto "*|*" --autonomous "*) AUTO_MODE=true;; esac
[ "$AUTO_MODE" = true ] || AUTO_MODE=$(gsd_run query check auto-mode --pick active ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null || echo "false")
PROJECT_PATH=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} --pick project_path); : "${PROJECT_PATH:?}"
PROJECT_MODE=$(grep -oiE 'roadmap-mode:[[:space:]]*[a-z]+' "$PROJECT_PATH" 2>/dev/null | head -1 | grep -oiE '(mvp|standard)' | tr 'A-Z' 'a-z')
if [ -z "$PROJECT_MODE" ]; then [ "$AUTO_MODE" = true ] && PROJECT_MODE=mvp || PROJECT_MODE=standard; fi
```

**MVP-mode template rule (passed to the roadmapper):** when `PROJECT_MODE=mvp`, under each `### Phase N:` header emit `**Mode:** mvp` on the line immediately after `**Goal:**` (per-phase mode). When `PROJECT_MODE=standard`, emit the standard template with no `**Mode:**` lines.

## Step 3: Dispatch by mode

**If `MODE=current`:**
- **Auto:** announce `Roadmap already elaborated against the strategy — nothing to regenerate.` and go to Step 5.
- **Interactive:** AskUserQuestion (header "Roadmap") — "Roadmap is already current (elaborated against your strategy). Re-elaborate anyway?" → options "No, continue" (default) / "Re-elaborate". "No" → Step 5. "Re-elaborate" → treat as `MODE=elaborate` and continue.

**If `MODE=create`, `elaborate`, or `extend`:** display the banner and spawn the roadmapper.

```
### GSD ► CREATING ROADMAP

◆ Spawning roadmapper... (runs in a subagent — no output until it returns, ~1–5 min; expected, not a freeze)
```

Spawn `gsd-roadmapper` with the block for the resolved `MODE`, passing `model="{ROADMAPPER_MODEL}"` — **omit the `model=` parameter entirely when `ROADMAPPER_MODEL` is `inherit` or empty** (an empty value 404s on runtimes without native tier aliases; omitting it inherits the orchestrator's model — #2517, see @gsd-core/references/model-profile-resolution.md). Substitute `${AGENT_SKILLS_ROADMAPPER}`, the Step-1 `{…_path}` / `{research_dir}` values (workstream-resolved; the root `.planning/` files when no workstream is set) and, for MVP projects, the Step-2 template rule.

**MODE=create:**

```text
Agent(prompt="
<planning_context>
<required_reading>
- {project_path} (Project context)
- {requirements_path} (v1 Requirements)
- {research_dir}/SUMMARY.md (Research findings - if exists)
- {config_path} (Granularity and mode settings)
- DOMAIN-MODEL.md, adr/*.md, SECURITY-STRATEGY.md, FRONTEND-ARCHITECTURE.md, TEST-STRATEGY.md, INFRA-STRATEGY.md, CICD-STRATEGY.md, LEGACY-INVENTORY.md, DESIGN-INVENTORY.md in the directory of {project_path} (locked strategy decisions and literal-source oracles - read every one that exists)
</required_reading>

<write_targets>
- ROADMAP.md: {roadmap_path}
- STATE.md: {state_path}
- REQUIREMENTS.md: {requirements_path}
</write_targets>

${AGENT_SKILLS_ROADMAPPER}
</planning_context>

<instructions>
Create the roadmap:
1. Derive phases from requirements (don't impose structure)
2. Map every v1 requirement to exactly one phase
3. Derive 2-5 success criteria per phase (observable user behaviors)
4. Detail the near-horizon phase(s); keep later phases coarse. Where strategy artifacts (ADR / SECURITY / FRONTEND / TEST / INFRA / CICD) exist, shape phase boundaries against those locked decisions AND write the marker `**Elaborated against strategy:** <artifacts> (<date>)` near the top of ROADMAP.md so the build loop never re-elaborates.
5. Apply the phase-template mode: {MVP template rule if PROJECT_MODE=mvp, else standard}
6. Validate 100% coverage
7. Write files immediately ({roadmap_path}, {state_path}, update {requirements_path} traceability), then return ROADMAP CREATED with a summary.
</instructions>
", subagent_type="gsd-roadmapper", model="{ROADMAPPER_MODEL}", description="Create roadmap")
```

**MODE=elaborate** (a coarse roadmap predates the strategy artifacts — mirrors `workflows/plan-phase/modes/strategy-elaboration.md`):

```text
Agent(prompt="<objective>Run ELABORATE-MODE (per your elaborate-mode spec): detail near-horizon {roadmap_path} phases + adjust boundaries against the now-locked strategy artifacts beside {project_path} (adr/*, SECURITY-STRATEGY.md, FRONTEND-ARCHITECTURE.md, TEST-STRATEGY.md, INFRA-STRATEGY.md, CICD-STRATEGY.md), preserving structure/numbering/requirement-mappings/user-edits, and write the idempotency marker `**Elaborated against strategy:** <artifacts> (<date>)`. Return ROADMAP ELABORATED + a change summary.</objective>
<write_targets>
- ROADMAP.md: {roadmap_path}
- STATE.md: {state_path}
- REQUIREMENTS.md: {requirements_path}
</write_targets>", subagent_type="gsd-roadmapper", model="{ROADMAPPER_MODEL}", description="Elaborate roadmap against strategy")
```

**MODE=extend** (a new milestone's requirements on top of an existing roadmap):

```text
Agent(prompt="
<planning_context>
<required_reading>
- {project_path} (current milestone context — `## Current Milestone`)
- {requirements_path} (this milestone's requirements)
- {roadmap_path} (existing roadmap — APPEND to it, do not regenerate)
- {state_path} (current_milestone / active milestone)
- {milestones_path} (if exists)
- {config_path} (phase_id_convention, granularity)
- {research_dir}/SUMMARY.md (if exists)
- strategy artifacts beside {project_path} (DOMAIN-MODEL.md, adr/*, SECURITY/FRONTEND/TEST/INFRA/CICD-STRATEGY.md, LEGACY/DESIGN-INVENTORY.md) — read every one that exists
</required_reading>

<write_targets>
- ROADMAP.md: {roadmap_path}
- STATE.md: {state_path}
- REQUIREMENTS.md: {requirements_path}
</write_targets>

${AGENT_SKILLS_ROADMAPPER}
</planning_context>

<instructions>
EXTEND the existing roadmap for the current milestone — do NOT regenerate:
1. Numbering: {when RESET_PHASES=true → "restart phase numbering at 1 for this milestone (the previous milestone's directories were already archived)"; else → "continue from the previous milestone's last phase number (v1.0 ended at phase 5 → v1.1 starts at phase 6)"}. Honor `phase_id_convention` from config.
2. Derive phases from THIS MILESTONE's requirements only; map each to exactly one phase.
3. Preserve all prior milestones' phases, numbering, requirement mappings, and user edits.
4. Detail the near-horizon phase(s); keep this milestone's later phases coarse — they get elaborated against this milestone's locked decisions at the end of ITS strategy chain (or at plan-phase §1.6), not baked now.
5. Do **NOT** write the `Elaborated against strategy` marker for the appended phases, and REMOVE any existing marker line: this milestone's strategy artifacts run AFTER this step, so the roadmap must stay unmarked until the chain-end elaborate pass (or plan-phase §1.6) details the new phases against the fresh decisions. Leaving it marked would suppress that elaboration.
6. Apply the phase-template mode: {MVP template rule if PROJECT_MODE=mvp, else standard}
7. Validate 100% coverage of this milestone's requirements. Write files immediately ({roadmap_path}, {state_path}, update {requirements_path} traceability), then return ROADMAP CREATED with a summary.
</instructions>
", subagent_type="gsd-roadmapper", model="{ROADMAPPER_MODEL}", description="Extend roadmap for milestone")
```

> **ORCHESTRATOR RULE:** the roadmapper **runs in a subagent** — after spawning, stop and wait (silence during the subagent run is expected; do not kill it, do not read files or run tests meanwhile). Then re-read `{roadmap_path}` — never route against the pre-spawn roadmap.

## Step 4: Present, approve, commit

**Handle the return.** If `## ROADMAP BLOCKED`: present the blocker, resolve with the user, re-spawn. If `## ROADMAP CREATED` / `## ROADMAP REVISED` / `ELABORATED`: read the ROADMAP.md and present it inline:

```
---

## Proposed Roadmap

**[N] phases** | **[X] requirements mapped** | All covered ✓

| # | Phase | Goal | Requirements | Success Criteria |
|---|-------|------|--------------|------------------|
| 1 | [Name] | [Goal] | [REQ-IDs] | [count] |
...

### Phase Details

**Phase 1: [Name]** — Goal: [goal]; Requirements: [REQ-IDs]; success criteria: 1. … 2. …
[... continue for all phases ...]

---
```

**Approval:** In **auto** mode, skip the gate — auto-approve. In **interactive** mode, AskUserQuestion (header "Roadmap"): "Approve" (commit + continue) / "Adjust phases" (get notes, re-spawn the roadmapper with a `<revision>` block editing files in place and the same `<write_targets>` block, loop until approved) / "Review full file" (`cat "{roadmap_path}"`, re-ask).

**Commit** (after approval or in auto) with the message matching the mode:

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
# #5548: drop inherited repo-location vars (set inside git hooks) so cwd, not GIT_DIR, picks ROOT.
unset GIT_ALTERNATE_OBJECT_DIRECTORIES GIT_OBJECT_DIRECTORY GIT_DIR GIT_WORK_TREE GIT_IMPLICIT_WORK_TREE GIT_GRAFT_FILE GIT_INDEX_FILE GIT_NO_REPLACE_OBJECTS GIT_REPLACE_REF_BASE GIT_PREFIX GIT_SHALLOW_FILE GIT_COMMON_DIR
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
INIT=$(gsd_run query init.new-milestone ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null); [[ "$INIT" == @file:* ]] && INIT=$(cat "${INIT#@file:}")
_gsd_field() { node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};const v=o[process.argv[2]];process.stdout.write(v==null?'':String(v))" "$1" "$2"; }
ROADMAP_PATH=$(_gsd_field "$INIT" roadmap_path); STATE_PATH=$(_gsd_field "$INIT" state_path); REQUIREMENTS_PATH=$(_gsd_field "$INIT" requirements_path)
# Fences are separate shells: Step 2's MODE is gone here. Re-derive it from the roadmap as
# committed BEFORE this run (HEAD) — the working-tree file was just written by the roadmapper,
# so re-running Step 2's on-disk test now would misread create as elaborate. No committed
# roadmap → create; a committed one → extend under --milestone, else elaborate.
MILESTONE_MODE=false; case " $GSD_ARGS " in *" --milestone "*) MILESTONE_MODE=true;; esac
MODE=create
if [ -n "$(git ls-tree --name-only HEAD -- "$ROADMAP_PATH" 2>/dev/null)" ]; then
  if [ "$MILESTONE_MODE" = true ]; then MODE=extend; else MODE=elaborate; fi
fi
if [ "$MODE" = extend ]; then MSG="docs: extend roadmap for milestone ([N] phases added)";
elif [ "$MODE" = elaborate ]; then MSG="docs: elaborate roadmap against strategy";
else MSG="docs: create roadmap ([N] phases)"; fi
gsd_run query commit "$MSG" --files "$ROADMAP_PATH" "$STATE_PATH" "$REQUIREMENTS_PATH" ${GSD_WS:+--ws=${GSD_WS##* }}
```

## Step 5.5: Offer capsule seeding

Right after roadmap approval is when this session's context is richest — the whole doctrine of context lifecycle is "plans are perishable; context is durable." Offer to seed phase context capsules now, before that context decays.

```bash
CL_ENABLED=$(gsd_run query config-get context_lifecycle.enabled --raw 2>/dev/null || echo true)
SEED_OFFER=$(gsd_run query config-get context_lifecycle.seed_offer --default prompt --raw 2>/dev/null || echo prompt)
```

- `CL_ENABLED=false` or `SEED_OFFER=off` → skip silently, continue to Step 5 unchanged.
- `SEED_OFFER=auto`, OR `AUTO_MODE=true` → `Skill(skill="gsd-context", args="seed --milestone --auto ${GSD_WS}")`, then continue to Step 5.
- `SEED_OFFER=prompt` (interactive) → ONE AskUserQuestion (header "Context") — "Seed phase context capsules now, while this session's context is richest? Recommended right after roadmap approval." → "Yes" (seed) / "Skip" (TEXT_MODE: numbered-list fallback). "Yes" → `Skill(skill="gsd-context", args="seed --milestone ${GSD_WS}")`, then continue to Step 5. "Skip" → continue to Step 5 unchanged.

Seeding quality is stamped honestly — a thin session produces `artifact-distilled` capsules, and that is fine.

## Step 5: Route onward

**If `MILESTONE_MODE=true`:** do NOT chain. Return control to the caller (`new-milestone` finishes its own remaining steps — todo linking, on-ramp). Print a one-line confirmation and stop.

**Otherwise resolve the phase to start on** — the active milestone's next phase from `roadmap.analyze` (milestone-scoped and convention-aware, never a hard-coded `1`: after `/gsd:new-milestone` phase 1 is archived, and milestone-prefixed ids start at `1-01`):

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
FIRST_PHASE=$(gsd_run query roadmap.analyze ${GSD_WS:+--ws=${GSD_WS##* }} --pick next_phase 2>/dev/null)
echo "FIRST_PHASE=${FIRST_PHASE}"
```

If `FIRST_PHASE` is empty (every phase of the milestone is already planned or done), print `Next: /gsd:progress ${GSD_WS}` and stop.

**Else if `AUTO_MODE=true`:** the roadmap now exists → land in the build loop by dispatching that phase's discussion via the **Skill** tool (never an Agent spawn):

```
Skill(skill="gsd-discuss-phase", args="${FIRST_PHASE} --auto ${GSD_WS}")
```

**Else (interactive standalone / chain-end pointer):** print the next-step pointer and stop:

```
---

## ▶ Next Up

**Phase ${FIRST_PHASE}: [Phase Name]** — [Goal from ROADMAP.md]

/clear then:

/gsd:discuss-phase ${FIRST_PHASE} ${GSD_WS} — gather context and clarify approach

Also: /gsd:plan-phase ${FIRST_PHASE} ${GSD_WS} — skip discussion, plan directly

---
```

</process>

<success_criteria>
- [ ] Exactly one ROADMAP.md write path per transition (create / elaborate / extend / current), chosen by the idempotency guard.
- [ ] When strategy artifacts exist, the produced ROADMAP.md carries `**Elaborated against strategy:**` so plan-phase §1.6 evaluates `skip` (born-elaborated).
- [ ] Auto mode chains to `gsd-discuss-phase` on the active milestone's next phase (`roadmap.analyze`, never a hard-coded `1`); interactive prints that `/gsd:discuss-phase` pointer; `--milestone` returns to the caller without chaining.
- [ ] Every planning path (guard, mode detection, roadmapper reading list, commit) is resolved from `init.new-milestone` with `--ws` forwarded — PROJECT.md shared at the root, REQUIREMENTS/ROADMAP/STATE workstream-scoped; flat mode resolves to the root `.planning/` files.
- [ ] The `gsd-roadmapper` agent is spawned (never re-implemented) and the roadmapper agent + §1.6 gate are left untouched.
</success_criteria>
