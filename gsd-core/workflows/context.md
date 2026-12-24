@~/.claude/gsd-core/references/response-language-directive.md

<purpose>
The runtime procedure behind `/gsd:context` — the knowledge lifecycle for durable project context. Doctrine: **plans are perishable; context is durable** — front-load knowledge, never plans. Capsules are evidence: anchored, verifiable (`gsd-tools context verify`), layered append-only, superseded — never deleted.

Modes:
- **seed** (`--milestone` | `--phase <N>`) — write quality-stamped context capsules while this session's context is richest (immediately after roadmap approval is ideal).
- **scout** (`--phase <N>`) — confirm-or-refute a capsule's Verified Facts against the live codebase.
- **flush** — calm knowledge checkpoint under context pressure (the context-monitor hook's target; also manual).
- **master** — curate `.planning/MASTER-CONTEXT.md` back to its ~150-line bound.
- **setup** — decide where knowledge lives, what may leave this machine, and how it is backed up. For new and existing projects.
- **check** — read-only: are the agent's notes still sound? A script, then a review and a resume test on request.
</purpose>

**TEXT_MODE fallback (issue #2012):** `AskUserQuestion` is Claude Code-only. Set `TEXT_MODE=true` if `--text` is present in `$ARGUMENTS` OR `text_mode` from config is true. When `TEXT_MODE` is active, replace every `AskUserQuestion` moment below (the scout offer, the master seed-first offer, any genuine choice in flush) with a plain-text numbered list and ask the user to type their choice number.

<process>

## Step 1: Initialize

**Runtime shim (REQUIRED — copy-paste verbatim):**

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
_GSD_SHIM_NAME="gsd-tools.cjs"; _GSD_RUNTIME_ROOT="${RUNTIME_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"; GSD_TOOLS="${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}"; _gsd_at() { for _p; do if [ -f "$_p" ]; then GSD_TOOLS="$_p"; return 0; fi; done; return 1; }; _gsd_main() { _G="$(git -C "$_GSD_RUNTIME_ROOT" worktree list --porcelain 2>/dev/null | LC_ALL=C sed -n '1s/^worktree //p')"; [ -n "$_G" ] || return 1; for _h in "" /.claude /.codex; do _gsd_at "$_G$_h/gsd-core/bin/$_GSD_SHIM_NAME" && return 0; done; return 1; }; _gsd_id_ok() { case "$("$1" runtime-identity --raw 2>/dev/null || true)" in '{"packageName":"@therocketcode/gsd-core"'*'}') return 0;; *) return 1;; esac; }; _gsd_homes() { set -- "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" "${ANTIGRAVITY_CONFIG_DIR:-$HOME/.gemini/antigravity}" "$HOME/.gemini/antigravity-ide" "$HOME/.gemini/antigravity-cli" "${AUGMENT_CONFIG_DIR:-$HOME/.augment}" "${CLINE_CONFIG_DIR:-$HOME/.cline}" "${CODEBUDDY_CONFIG_DIR:-$HOME/.codebuddy}" "${CODEX_HOME:-$HOME/.codex}" "${COPILOT_CONFIG_DIR:-${COPILOT_HOME:-$HOME/.copilot}}" "${CURSOR_CONFIG_DIR:-$HOME/.cursor}" "${HERMES_HOME:-$HOME/.hermes}" "${KILO_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/kilo}" "${KIMI_CONFIG_DIR:-$HOME/.config/agents}" "$HOME/.agents" "${KIMI_CODE_HOME:-$HOME/.kimi-code}" "${OPENCODE_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode}" "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}" "${QWEN_CONFIG_DIR:-$HOME/.qwen}" "${TRAE_CONFIG_DIR:-$HOME/.trae}" "${WINDSURF_CONFIG_DIR:-$HOME/.codeium/windsurf}" "${ZCODE_CONFIG_DIR:-$HOME/.zcode}" "${GROK_AGENTS_HOME:-$HOME/.agents}"; for _h; do _gsd_at "$_h/gsd-core/bin/${_GSD_SHIM_NAME}" && return 0; done; return 1; }; if _gsd_at "${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.claude/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.codex/gsd-core/bin/${_GSD_SHIM_NAME}" || _gsd_main; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif _gsd_homes; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif unset -f gsd_run; _G="$(command -v gsd_run)"; [ -n "$_G" ] && _gsd_id_ok "$_G"; then GSD_TOOLS="$_G"; gsd_run() { "$GSD_TOOLS" "$@"; }; else echo "ERROR: gsd-tools.cjs not found at $GSD_TOOLS and no identity-proving gsd_run is on PATH. Run: npx -y @therocketcode/gsd-core@latest --claude --local" >&2; exit 1; fi; GSD_IDENTITY_STATUS=unverified; _gsd_id_ok gsd_run && GSD_IDENTITY_STATUS=ok; export GSD_IDENTITY_STATUS; [ "$GSD_IDENTITY_STATUS" = ok ] || echo "WARNING: \"$GSD_TOOLS\" did not prove it is @therocketcode/gsd-core - it is either a different package or an @therocketcode/gsd-core older than the runtime-identity verb. See docs/how-to/diagnose-a-foreign-gsd-tools.md" >&2; if [ -n "${CLAUDE_ENV_FILE:-}" ] && [ -n "${GSD_TOOLS:-}" ]; then printf "export PATH='%s':\"\$PATH\"\n" "${GSD_TOOLS%/*}" >> "$CLAUDE_ENV_FILE" 2>/dev/null || true; fi
MODE=""; case " $GSD_ARGS " in *" seed "*) MODE=seed;; *" scout "*) MODE=scout;; *" flush "*) MODE=flush;; *" master "*) MODE=master;; *" check "*) MODE=check;; *" setup "*) MODE=setup;; esac
PHASE=$(printf '%s\n' "$GSD_ARGS" | sed -n 's/.*--phase[= ]*\([^ ]*\).*/\1/p')
MILESTONE_MODE=false; case " $GSD_ARGS " in *" --milestone "*) MILESTONE_MODE=true;; esac
ENABLED=$(gsd_run query config-get context_lifecycle.enabled --raw 2>/dev/null || echo true)
DATE=$(date +%Y-%m-%d)
# Workstream scope (references/workstream-flag.md): parse `--ws <name>` (every fence below
# re-parses it — fences are separate shells) and resolve ROADMAP/STATE from init.resume.
# No workstream → the root .planning/ files, exactly as before.
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
INIT=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null); [[ "$INIT" == @file:* ]] && INIT=$(cat "${INIT#@file:}")
_gsd_field() { node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};const v=o[process.argv[2]];process.stdout.write(v==null?'':String(v))" "$1" "$2"; }
ROADMAP_PATH=$(_gsd_field "$INIT" roadmap_path); STATE_PATH=$(_gsd_field "$INIT" state_path)
echo "context_paths: ws=${GSD_WS##* } roadmap=$ROADMAP_PATH state=$STATE_PATH"
```

**Guards:**
- `ENABLED` is `false` → print `Context lifecycle is disabled (context_lifecycle.enabled: false).` and stop.
- `MODE` is `setup` → read `gsd-core/workflows/context/modes/setup.md` now and follow it; the guards below do not apply (it needs no `.planning/`).
- `MODE` is `check` → read `gsd-core/workflows/context/modes/check.md` now and follow it; the guards below do not apply (it needs no `.planning/`).
- No `.planning/` directory → `No GSD project here — nothing to seed or flush.` Stop.
- No `MODE` → print `Usage: /gsd:context <seed|scout|flush|master|check|setup> [--milestone] [--phase <N>] [--ws <name>]` and stop.
- seed/scout with no ROADMAP.md at `ROADMAP_PATH` (workstream-scoped under `--ws` or an active workstream) → `No roadmap yet — run /gsd:roadmap first, then seed.` Stop.

Then execute the matching mode below, end-to-end. `GSD_WS` (`--ws <name>` or empty) is threaded into every `gsd_run` call below that reads or writes workstream-scoped files.

## Mode: seed

**Scope:** `--phase <N>` → that phase only. Otherwise (or with `--milestone`) → every phase of the active milestone, plus MASTER-CONTEXT when warranted (step 6).

**1. Ingest** (skip what doesn't exist): ROADMAP.md (active-milestone phases + goals), PROJECT.md, STATE.md, all strategy artifacts beside PROJECT.md (`adr/*.md`, DOMAIN-MODEL.md, SECURITY-STRATEGY.md, FRONTEND-ARCHITECTURE.md, TEST-STRATEGY.md, INFRA-STRATEGY.md, CICD-STRATEGY.md), `research/` (SUMMARY.md first), and investigation/deep-design docs they point at.

**2. The writing rule (non-negotiable):** THE ORCHESTRATOR WRITES CAPSULES ITSELF — never delegate capsule writing to fresh-context agents: their empty context is the very thing this feature exists to fix, and a capsule authored by an agent that just skimmed the artifacts is hollow-but-plausible — worse than none. Where the runtime offers **context-inheriting forks** you MAY fork per phase to parallelize; otherwise write sequentially inline. (Explore agents may *check* facts — never author the capsule.)

**3. Per phase** — resolve paths, then branch on what exists:

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
PHASE_N="{N}"   # the phase this run resolves (run the block once per phase; each fence is its own shell)
INIT=$(gsd_run query init.phase-op "${PHASE_N}" ${GSD_WS:+--ws=${GSD_WS##* }}); [[ "$INIT" == @file:* ]] && INIT=$(cat "${INIT#@file:}")
# The capsule: the phase's existing CONTEXT.md (init context_path), else <phase_dir>/<padded_phase>-CONTEXT.md.
CAPSULE=$(node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};process.stdout.write(o.context_path||(o.phase_dir&&o.padded_phase?o.phase_dir+'/'+o.padded_phase+'-CONTEXT.md':''))" "$INIT")
[ -n "$CAPSULE" ] || { echo "phase ${PHASE_N} not found — no capsule path" >&2; exit 1; }
# Decide absence MECHANICALLY with test -f; consult provenance ONLY for existing files.
if [ ! -f "$CAPSULE" ]; then echo "ABSENT"; else gsd_run context provenance --file "$CAPSULE" 2>/dev/null; fi
```

- **`ABSENT`** (`test -f` false — no capsule on disk) → Read `gsd-core/templates/context-capsule.md` now (lazily). It is RENDER-DIRECT: copy its body as the skeleton (frontmatter starts at byte 0), REPLACE every `[placeholder]`, and **STRIP all HTML guidance comments AND the placeholder example bullets** (e.g. the `src/example.js:42` anchor line) before writing — leftovers make `context verify` flag phantom anchors at birth.
- **File exists WITH provenance** (non-null) → append a `## Seed refresh (<date>)` layer at the bottom ONLY — new/updated facts, decisions, pitfalls. Never edit, reorder, or delete earlier layers; later layers supersede.
- **File exists WITHOUT provenance** (`null` — plain discuss-phase output) → do NOT touch it; list it in the final report as "already has discussion context — left as-is".

**4. Anchor every Verified Fact:** `[anchor: path[:line] "exact substring from the file"]` — line advisory; the substring is what verify greps. `ext:<repo>/path` for other repos (skipped by verify). No anchor → not a Verified Fact: move it to Locked Decisions or drop it.

**5. Stamp quality honestly** — the frontmatter contract is `quality: rich | artifact-distilled | thin`:

| Stamp | When |
|---|---|
| `rich` | this session did substantial verified exploration relevant to the phase (read the code, ran things, confirmed claims first-hand) |
| `artifact-distilled` | synthesized from artifacts only (roadmap/strategy/research) — no first-hand verification |
| `thin` | neither — sparse session; downstream treats it as a starting point, not answers |

Never inflate the stamp: it is the defense that lets downstream calibrate trust.

**6. MASTER-CONTEXT (milestone scope only):** render `gsd-core/templates/master-context.md` → `MASTER-CONTEXT.md` next to PROJECT.md (`init.resume` `project_path`; `.planning/` unless `GSD_PROJECT` names a project) (same render-direct strip rules) ONLY when cross-phase content exists: multi-repo (`planning.sub_repos` in config), brownfield (**Mode:** in PROJECT.md), an existing investigation/research corpus, or a `rich`-quality session. Otherwise skip — no MASTER means zero re-anchor overhead for small projects. If MASTER already exists, refresh it in place per its curation rules (supersede; never silently drop what is still true).

**7. Verify at birth, then commit:**

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
PHASE_N="{N}"   # per capsule: the phase just written
gsd_run context verify --phase "${PHASE_N}" ${GSD_WS:+--ws=${GSD_WS##* }}   # per capsule; after a milestone seed: gsd_run context verify --milestone ${GSD_WS:+--ws=${GSD_WS##* }} (covers MASTER too)
```

Fix every claim that fails at birth — correct the path/substring or demote the claim — and re-run until clean. Then commit (`query commit` honors `commit_docs`):

```bash
CAPSULE_FILES="{capsule_files}"   # every capsule/index path written above, space-separated
# An empty list would stage all of .planning/ (every scope): commit nothing instead.
[ -n "${CAPSULE_FILES// /}" ] || { echo "No capsule written — nothing to commit."; exit 0; }
# shellcheck disable=SC2046  # one argument per path on purpose: a command substitution splits in bash and zsh
gsd_run query commit "docs(context): seed context capsules" --files $(printf '%s' "$CAPSULE_FILES")
```

Report: capsules written (with quality stamps), plain CONTEXT.md files skipped, and whether MASTER was created — with the reason either way.

## Mode: scout

Requires a phase (`--phase <N>`, default: the active phase from STATE.md). Guard: the capsule must exist WITH provenance; otherwise report `Nothing to scout — seed this phase first.` and stop.

1. Extract the capsule's **Verified Facts** claims across all layers (latest layer supersedes).
2. Spawn **2–3 explorer subagents** ("Explore" type) in parallel, splitting the claims between them. Prompt each: "For each claim, CONFIRM or REFUTE it against the live codebase. Do not trust the claim — hunt for counter-evidence first. Return per claim: verdict, evidence (path + exact substring), and the corrected claim when refuted."
3. Append the findings as a `## Scout corrections (<date>)` layer, opening with the line: *corrections below override the corresponding claims above.* Refuted/corrected claims get full entries with fresh anchors; confirmed claims share one summary line.
4. Commit: `gsd_run query commit "docs(context): scout corrections phase {N}" --files "{capsule_path}"`.

**When offered:** pre-discussion, when provenance quality is `rich` AND the capsule is older than `context_lifecycle.verify_max_age_commits` commits — offered, never forced. AskUserQuestion (header "Scout") — "Capsule is rich but aging. Confirm-or-refute its facts against the live code first?" → "Scout" / "Skip" (TEXT_MODE: numbered list).

## Mode: flush

A **calm knowledge checkpoint** — the context-monitor hook's target, also invocable manually. Explicitly: this is a checkpoint, not an emergency save — do not stop the user's work, do not suggest a fresh session, no urgency language. Make the four writes and return to what you were doing.

1. **MASTER-CONTEXT.md** (if present): supersede stale entries in place per its curation rules; add the new load-bearing facts this session established (anchored).
2. **Active phase capsule** (active phase from STATE.md): append an `## Orchestrator curation (<date>)` layer with this session's phase-scoped knowledge — decisions taken, pitfalls hit, facts verified.
3. **Your own memory and the handoff:** if the runtime gives you a persistent memory folder, update it: one fact per note, correct or remove stale notes, keep the index short. Never store secret values there, and never copy it into the repository. In STATE.md, record the open actions and the exact next step. If the project configures a memory backup (`context_lifecycle.backup_status_file`), run it.
4. **Session position + commit:**

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
INIT=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null); [[ "$INIT" == @file:* ]] && INIT=$(cat "${INIT#@file:}")
_gsd_field() { node -e "let o={};try{o=JSON.parse(process.argv[1])}catch{};const v=o[process.argv[2]];process.stdout.write(v==null?'':String(v))" "$1" "$2"; }
STATE_PATH=$(_gsd_field "$INIT" state_path); PROJECT_PATH=$(_gsd_field "$INIT" project_path); : "${PROJECT_PATH:?}"   # MASTER-CONTEXT.md sits next to PROJECT.md
REC=$(gsd_run query state.record-session --stopped-at "<one line: current position>" --resume-file "<active capsule path>" ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null)
# state.record-session exits 0 even when it wrote nothing (e.g. {"error":"STATE.md not found"}) — check the result.
[ "$(_gsd_field "$REC" recorded)" = true ] || echo "flush_session: NOT recorded — state.record-session returned ${REC:-<no output>} (state_path=${STATE_PATH:-<unresolved>})"
gsd_run query commit "docs(context): flush knowledge checkpoint" --files "${PROJECT_PATH%/*}/MASTER-CONTEXT.md" <capsule> ${STATE_PATH:+"$STATE_PATH"}
```

If the fence printed `flush_session: NOT recorded`, say so in the flush summary — the session position was not saved (wrong or missing `--ws`, or no STATE.md) — rather than reporting a clean checkpoint.

No interaction is normally needed; if a genuine choice arises (e.g. two candidate active phases), AskUserQuestion (TEXT_MODE: numbered list).

## Mode: master

Curate `.planning/MASTER-CONTEXT.md` — it is an INDEX, not an archive.

Guard: no MASTER file → AskUserQuestion (header "Master") — "No MASTER-CONTEXT.md yet. Seed the milestone now?" → "Seed" (run Mode: seed with milestone scope, then continue here) / "Cancel" (stop). TEXT_MODE: numbered list.

1. **Re-bound to ~150 lines** — a curation target, not a truncation: losing knowledge is worse than a long-ish file.
2. **Supersede dead facts** — replace/annotate in place; never silently drop what is still true.
3. **Push depth into deep docs** — any section past a few lines moves its detail into `research/`, an ADR, or an investigation doc, and **Key references** gains a pointer line (path — what the reader gets and when to open it).
4. **Verify + commit:**

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1)
gsd_run context verify --milestone ${GSD_WS:+--ws=${GSD_WS##* }}
PROJECT_PATH=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} --pick project_path); : "${PROJECT_PATH:?}"
gsd_run query commit "docs(context): curate MASTER-CONTEXT" --files "${PROJECT_PATH%/*}/MASTER-CONTEXT.md"
```

Fix flagged anchors — or annotate them `[STALE — <date>]` — before committing.

</process>

<success_criteria>
- [ ] seed: capsules written by THIS orchestrator (forks only when context-inheriting), honestly quality-stamped, verify-clean at birth; re-seed appended `## Seed refresh`; provenance-less CONTEXT.md untouched and reported.
- [ ] scout: 2–3 explorers confirm-or-refute; findings landed as `## Scout corrections` overriding earlier claims.
- [ ] flush: MASTER + active capsule + `state.record-session` updated calmly; the user's work was never interrupted.
- [ ] master: MASTER re-bounded to ~150 lines, depth pushed into deep docs, `context verify --milestone` run after.
- [ ] setup: an existing system was kept, sensitive notes were named before the backup question, and nothing left the machine without a yes.
- [ ] check: nothing was changed without the user's decision; what was not checked was said.
- [ ] Every `.planning/` write committed via `query commit`; every interactive moment has a TEXT_MODE fallback.
</success_criteria>
