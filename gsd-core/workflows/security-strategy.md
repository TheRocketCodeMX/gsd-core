@~/.claude/gsd-core/references/response-language-directive.md

<purpose>
Decide the app-wide, decide-once security posture — the prerequisite gate per-feature enforcement inherits — thin and scale-to-zero. Runs after recommend-architecture, before infrastructure/cicd/plan. Produces `.planning/SECURITY-STRATEGY.md`, registered as a canonical reference. Enforcement stays folded (the planner's per-phase threat models, gsd-security-auditor, secure-phase, cicd supply-chain). Recommends; the user decides.
</purpose>

<required_reading>
@~/.claude/gsd-core/references/security-posture.md
@~/.claude/gsd-core/templates/security-strategy.md
</required_reading>

<process>

## Step 1: Initialize

```bash
_GSD_SHIM_NAME="gsd-tools.cjs"; _GSD_RUNTIME_ROOT="${RUNTIME_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"; GSD_TOOLS="${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}"; _gsd_at() { for _p; do if [ -f "$_p" ]; then GSD_TOOLS="$_p"; return 0; fi; done; return 1; }; _gsd_main() { _G="$(git -C "$_GSD_RUNTIME_ROOT" worktree list --porcelain 2>/dev/null | LC_ALL=C sed -n '1s/^worktree //p')"; [ -n "$_G" ] || return 1; for _h in "" /.claude /.codex; do _gsd_at "$_G$_h/gsd-core/bin/$_GSD_SHIM_NAME" && return 0; done; return 1; }; _gsd_id_ok() { case "$("$1" runtime-identity --raw 2>/dev/null || true)" in '{"packageName":"@therocketcode/gsd-core"'*'}') return 0;; *) return 1;; esac; }; _gsd_homes() { set -- "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" "${ANTIGRAVITY_CONFIG_DIR:-$HOME/.gemini/antigravity}" "$HOME/.gemini/antigravity-ide" "$HOME/.gemini/antigravity-cli" "${AUGMENT_CONFIG_DIR:-$HOME/.augment}" "${CLINE_CONFIG_DIR:-$HOME/.cline}" "${CODEBUDDY_CONFIG_DIR:-$HOME/.codebuddy}" "${CODEX_HOME:-$HOME/.codex}" "${COPILOT_CONFIG_DIR:-${COPILOT_HOME:-$HOME/.copilot}}" "${CURSOR_CONFIG_DIR:-$HOME/.cursor}" "${HERMES_HOME:-$HOME/.hermes}" "${KILO_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/kilo}" "${KIMI_CONFIG_DIR:-$HOME/.config/agents}" "$HOME/.agents" "${KIMI_CODE_HOME:-$HOME/.kimi-code}" "${OPENCODE_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode}" "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}" "${QWEN_CONFIG_DIR:-$HOME/.qwen}" "${TRAE_CONFIG_DIR:-$HOME/.trae}" "${WINDSURF_CONFIG_DIR:-$HOME/.codeium/windsurf}" "${ZCODE_CONFIG_DIR:-$HOME/.zcode}" "${GROK_AGENTS_HOME:-$HOME/.agents}"; for _h; do _gsd_at "$_h/gsd-core/bin/${_GSD_SHIM_NAME}" && return 0; done; return 1; }; if _gsd_at "${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.claude/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.codex/gsd-core/bin/${_GSD_SHIM_NAME}" || _gsd_main; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif _gsd_homes; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif unset -f gsd_run; _G="$(command -v gsd_run)"; [ -n "$_G" ] && _gsd_id_ok "$_G"; then GSD_TOOLS="$_G"; gsd_run() { "$GSD_TOOLS" "$@"; }; else echo "ERROR: gsd-tools.cjs not found at $GSD_TOOLS and no identity-proving gsd_run is on PATH. Run: npx -y @therocketcode/gsd-core@latest --claude --local" >&2; exit 1; fi; GSD_IDENTITY_STATUS=unverified; _gsd_id_ok gsd_run && GSD_IDENTITY_STATUS=ok; export GSD_IDENTITY_STATUS; [ "$GSD_IDENTITY_STATUS" = ok ] || echo "WARNING: \"$GSD_TOOLS\" did not prove it is @therocketcode/gsd-core - it is either a different package or an @therocketcode/gsd-core older than the runtime-identity verb. See docs/how-to/diagnose-a-foreign-gsd-tools.md" >&2; if [ -n "${CLAUDE_ENV_FILE:-}" ] && [ -n "${GSD_TOOLS:-}" ]; then printf "export PATH='%s':\"\$PATH\"\n" "${GSD_TOOLS%/*}" >> "$CLAUDE_ENV_FILE" 2>/dev/null || true; fi
GSD_WS="${GSD_WS:-}"; PROJECT_PATH=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} --pick project_path); : "${PROJECT_PATH:?}"; PROJECT_DIR="${PROJECT_PATH%/*}"
COMMIT_DOCS=$(gsd_run query config-get commit_docs --raw 2>/dev/null || echo "true")
RESPONSE_LANG=$(gsd_run query config-get response_language --raw 2>/dev/null || true)
ls "${PROJECT_PATH}" >/dev/null 2>&1 && echo "PROJECT_FOUND" || echo "NO_PROJECT"
echo "PROJECT_DIR=${PROJECT_DIR}"   # every .planning/<artifact> this skill names for a project-level file (PROJECT.md, the strategy docs, adr/, the discussion log) is this directory: .planning, or .planning/<name> under GSD_PROJECT
ls "${PROJECT_DIR}/adr"/*.md >/dev/null 2>&1 && echo "HAS_ADR" || echo "NO_ADR"
ls "${PROJECT_DIR}/SECURITY-STRATEGY.md" >/dev/null 2>&1 && echo "EXISTS" || echo "NEW"
gsd_run query config-get workflow.security_asvs_level 2>/dev/null || echo "1"
```

**If `NO_PROJECT`:** read `@~/.claude/gsd-core/references/strategy-standalone.md` and follow it.
**If `NO_ADR`:** unless recommend-architecture is a ledgered skip (`gsd_run query project strategy-skipped recommend-architecture --raw` = `true` → note once, don't re-offer), tell the user "No architecture decision found — I'll derive the posture from PROJECT.md/REQUIREMENTS directly. (Consider `/gsd:recommend-architecture` first for trust-boundary grounding.)" Then proceed with the docs at hand (the ADR sharpens topology/trust boundaries; it is not required).
**If `RESPONSE_LANG` non-empty:** user-facing text in that language; keep ASVS/STRIDE/regime names (PCI/HIPAA/GDPR) and technical terms in English.
**Text mode** (`--text` OR `workflow.text_mode: true`): replace every `AskUserQuestion` with a plain-text numbered list.
**If `EXISTS` and not `--auto`:** ask Update / View / Skip (header "Security"). On Skip: exit. On View: show then Update/Skip.

## Step 2: Load context

```bash
GSD_WS="${GSD_WS:-}"; PROJECT_PATH=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} --pick project_path); : "${PROJECT_PATH:?}"; PROJECT_DIR="${PROJECT_PATH%/*}"
gsd_run query project mode 2>/dev/null   # the recorded mode (Origin/Design/Code-quality) — robust + placeholder-aware
cat "${PROJECT_DIR}/adr"/*.md 2>/dev/null | tail -150                       # topology + trust boundaries
cat "${PROJECT_DIR}/DOMAIN-MODEL.md" 2>/dev/null || true                    # actors/roles for the authz model
```

**Read `@~/.claude/gsd-core/references/security-posture.md` now** — the hybrid spine, ASVS-by-context, the floor + trigger-rungs, the regime master-switch, the authz ladder, the auth-method matrix, the threat-model parent, and the secure-SDLC DoD. **Grounding maturity governs depth** — draft from the ADR / DOMAIN-MODEL / PROJECT.md and confirm; reserve `AskUserQuestion` for genuine decision points. **Scale-to-zero:** for a low-sensitivity app, resolve the whole posture in one screen.

**Brownfield mode (existing code — assess-then-evolve).** When `## Mode` records Origin = brownfield-extend / rewrite-refactor, or — when `## Mode` is absent — `.planning/codebase/*.md` / real source is present, do NOT only forward-decide the target posture: also **audit the current posture and produce a remediation plan**. Read `@~/.claude/gsd-core/references/brownfield-adaptation.md` and scan the existing code/maps for the posture-relevant facts — current auth method + session handling, secrets handling (hardcoded? env? a manager?), input validation/output encoding at the edges, authz enforcement points, transport/at-rest encryption, dependency/supply-chain hygiene. Record each gap as a **decision card** (current → target (the floor/ASVS rung) → gap cost: data-exposure blast radius · exploitability · reversibility → Follow / Improve / Refactor) and **default-select Improve**; sequence remediation (don't block the milestone on a full rewrite). **For Code-quality = vibe-coded-to-harden this is the heart of the skill** — assume auth/secrets/validation are thin-or-absent and produce the hardening remediation roadmap, not a greenfield posture. Greenfield (no existing code) keeps the forward derivation below as the default.

**Design-aware (when `## Mode` records a provided design — `gsd_run query project mode`).** `model-domain` lifts the design's *vocabulary*, not its *screens* — so scan the design (or `.planning/DESIGN-INVENTORY.md`'s covered surfaces + screens, once written) for **attack-surface / authz signals** the screens reveal: an admin / impersonation / "log in as user" flow, a bulk-export or "download all", a public file-upload, a payments/PII screen, role-gated areas. Feed these into the trust-boundary parent + the authz model so a security-relevant surface the design shows isn't seen for the first time per-phase. Keep it light — design is not security's authority axis — but light must not mean blind.

## Step 3: Data classification + regime

`AskUserQuestion` (header "Security") only if the docs don't answer: "What's the most sensitive data this handles, and does any regulatory regime apply (GDPR / HIPAA / PCI / FedRAMP / none)?" Classify: public / internal / confidential / regulated. The regime is the **master switch** (Step 4 + the floor↑rungs).

## Step 4: Derive the ASVS level — and write it back

Derive from context (data sensitivity × blast radius × regulatory exposure): L1 = public/low-sensitivity; L2 = sensitive personal/financial / authenticated multi-tenant / regulated domain; L3 = safety/mission-critical / systemic blast radius. **Do not leave the static default for a real app.** Write it back so the planner + auditor consume it:

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS="${GSD_WS:-}"; _TWS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1); GSD_WS="${_TWS:-$GSD_WS}"
ASVS_LEVEL="{asvs_level}"   # 1 | 2 | 3, the posture decision above (this fence is its own shell); the scope Step 8 commits
case "$ASVS_LEVEL" in 1|2|3) ;; *) echo "ASVS level must be 1, 2 or 3, got: $ASVS_LEVEL" >&2; exit 1;; esac
gsd_run query config-set workflow.security_asvs_level "$ASVS_LEVEL" ${GSD_WS:+--ws=${GSD_WS##* }}
```

## Step 5: Authz model + auth method

From DOMAIN-MODEL's actors/roles (or ask): record the authz model — **RBAC** (few stable roles) → **+ABAC** (context/attribute decisions, role explosion) → **+ReBAC** (relationship-derived: sharing/nesting/multi-tenant hierarchy) — and the **auth method** (opaque-cookie session default for first-party web; short-lived JWT for OAuth/service/stateless APIs — never as a long-lived web session; OIDC for SSO; API keys for M2M). When the choice hinges on a current best-maintained IdP/authz library, runtime-verify it (WebSearch) and record dated. The FE-side CORS/CSRF defaults belong in the seam (`fe-be-seam.md`) — point, don't restate.

## Step 5.5: How access is built and proven

**Read `@~/.claude/gsd-core/references/access-rules.md` now.** Decide and record: the one place where the login check sits (the route group), the **public routes with a reason each**, the test that visits every route, how ownership is checked, and what production does when a protection's setting is missing (it refuses to start).

**Existing code:** make the inventory first (its section "list first, then judge") and run `gsd_run project guards`. Each gap is a decision card that says who can reach it, in which environment, under which switch and what data is behind it. Something that looks open in a live system is told to the user **now**, before the rest of the strategy, and stays out of public issues and commits.

## Step 6: Threat-model parent + secrets + DoD

- **App-wide trust boundaries + data-flow + top-level STRIDE** — the *parent* per-phase threat models inherit (the framework's planner→security-auditor→secure-phase flow refines it per phase; a pure refactor inherits-and-attests).
- **Secrets/key strategy** — workload-identity-first; the secret-manager rung. Pointer to `infrastructure-strategy` for the cloud-specific config.
- **Security DoD** — which CI gates block at this tier (floor: SCA + secret-scan + lockfile + SAST-on-changed; L2+: SAST-blocking + DAST against a running copy, not a reason for staging + authz/crypto tests; consumed by `cicd-strategy`).

<!-- FORK:context BEGIN -->
After each elicitation round, append it to `.planning/PROJECT-DISCUSSION-LOG.md` per `gsd-core/references/context-lifecycle.md` (skip if `context_lifecycle.discussion_logs` is disabled).
<!-- FORK:context END -->

## Step 7: Present & write

**Recommend, don't dictate.** Present via `AskUserQuestion` (header "Security"): the derived posture in one paragraph (classification + ASVS level + authz/auth + the DoD), and any rung above the floor with its trigger. Once approved, render `@~/.claude/gsd-core/templates/security-strategy.md` and write to `{PROJECT_DIR}/SECURITY-STRATEGY.md` (the directory Step 1 printed). Keep it half-a-page for L1; grow only with the tier.

## Step 8: Commit

```bash
IFS= read -rd '' GSD_ARGS <<'GSD_ARGS_END' || true
$ARGUMENTS
GSD_ARGS_END
GSD_ARGS=${GSD_ARGS%$'\n'}
GSD_WS="${GSD_WS:-}"; _TWS=$(echo " $GSD_ARGS" | sed -nE 's/.* --ws +["'\'']?([A-Za-z0-9][A-Za-z0-9._-]*).*/--ws \1/p' | head -1); GSD_WS="${_TWS:-$GSD_WS}"; PROJECT_PATH=$(gsd_run query init.resume ${GSD_WS:+--ws=${GSD_WS##* }} --pick project_path); : "${PROJECT_PATH:?}"; PROJECT_DIR="${PROJECT_PATH%/*}"
CONFIG_PATH=$(gsd_run query config-path --raw ${GSD_WS:+--ws=${GSD_WS##* }})
COMMIT_DOCS=$(gsd_run query config-get commit_docs --raw ${GSD_WS:+--ws=${GSD_WS##* }} 2>/dev/null || echo "true")  # own shell: re-derive
gsd_run project strategy-done security-strategy 2>/dev/null || true  # flip the Strategy Plan row — the grounding gate keys on `done`
if [ "$COMMIT_DOCS" = "true" ]; then
  # The discussion log is part of the durable record — commit it with the docs it explains (empty when absent/disabled).
  DLOG=$([ -f "${PROJECT_DIR}/PROJECT-DISCUSSION-LOG.md" ] && echo "${PROJECT_DIR}/PROJECT-DISCUSSION-LOG.md")
  gsd_run query commit "docs: record security posture" --files "${PROJECT_DIR}/SECURITY-STRATEGY.md" "${CONFIG_PATH}" "${PROJECT_PATH}" ${DLOG:+"$DLOG"}
else
  echo "SECURITY-STRATEGY.md written but not committed (commit_docs is false)."
fi
```

## Step 9: Wrap up

Display:
```
SECURITY-STRATEGY.md written — security posture decided.

  Data: [classification]; Regime: [PCI/HIPAA/GDPR/none]; ASVS level: [N] (written to config)
  Authz: [RBAC/ABAC/ReBAC]; Auth: [cookie-session/JWT/OIDC]
  Threat-model parent recorded; Security DoD: [floor / L2 / L3 gates]

Next: /gsd:frontend-architecture (if the project has a frontend) → /gsd:testing-strategy → /gsd:roadmap
```

**Auto-advance (chain):** after this skill, follow `@~/.claude/gsd-core/workflows/strategy-chain/modes/advance.md` with `CURRENT=security-strategy` — in `--auto` it dispatches the next `## Strategy Plan` step (honoring skips) onward to the build loop; interactive runs use the `Next:` pointer above.

**Roadmap reconciliation** (only when `{planning_root}/ROADMAP.md` already exists (`{planning_root}`: the active scope's root, from `planning.inspect`) — on a greenfield chain that reaches this step before a roadmap is written, skip silently: there is nothing to reconcile against)**:** scan ROADMAP.md — if a phase assumes a security control this posture mandates (or now requires an authz/secrets phase), SAY SO and offer `/gsd:phase --edit`. Never leave a known contradiction unspoken.

</process>

<critical_rules>
- **Scale-to-zero.** Don't impose ceremony on a low-sensitivity app (the security-binder trap); don't leave the ASVS default for a real app (the under-engineering trap).
- **Decide-once posture only.** Enforcement stays folded (planner threat models / security-auditor / secure-phase / cicd). Don't duplicate per-feature checks here.
- **Write the ASVS level back to config** so the planner + auditor consume it unchanged.
- **Recommend, don't dictate.** Respect `commit_docs` / `response_language`.
</critical_rules>

<success_criteria>
- Data classified + regime(s) identified
- ASVS level derived from context and written back to `workflow.security_asvs_level` config
- Authz model + auth method recorded (consuming model-domain actors)
- App-wide trust-boundary/threat-model parent + secrets strategy + security DoD recorded
- Scale-to-zero respected; SECURITY-STRATEGY.md written + committed (when commit_docs is true); user directed onward
</success_criteria>
