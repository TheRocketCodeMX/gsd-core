# Mode: setup

Decide where this project's knowledge lives, what may leave this machine, and how it is backed up. Works with or without `.planning/`. Every step can be the last one. Ask before each change; a "yes" to one step is not a "yes" to the next.

## 1. Look first (always)

```bash
_GSD_SHIM_NAME="gsd-tools.cjs"; _GSD_RUNTIME_ROOT="${RUNTIME_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"; GSD_TOOLS="${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}"; _gsd_at() { for _p; do if [ -f "$_p" ]; then GSD_TOOLS="$_p"; return 0; fi; done; return 1; }; _gsd_main() { _G="$(git -C "$_GSD_RUNTIME_ROOT" worktree list --porcelain 2>/dev/null | LC_ALL=C sed -n '1s/^worktree //p')"; [ -n "$_G" ] || return 1; for _h in "" /.claude /.codex; do _gsd_at "$_G$_h/gsd-core/bin/$_GSD_SHIM_NAME" && return 0; done; return 1; }; _gsd_id_ok() { case "$("$1" runtime-identity --raw 2>/dev/null || true)" in '{"packageName":"@therocketcode/gsd-core"'*'}') return 0;; *) return 1;; esac; }; _gsd_homes() { set -- "${CLAUDE_CONFIG_DIR:-$HOME/.claude}" "${ANTIGRAVITY_CONFIG_DIR:-$HOME/.gemini/antigravity}" "$HOME/.gemini/antigravity-ide" "$HOME/.gemini/antigravity-cli" "${AUGMENT_CONFIG_DIR:-$HOME/.augment}" "${CLINE_CONFIG_DIR:-$HOME/.cline}" "${CODEBUDDY_CONFIG_DIR:-$HOME/.codebuddy}" "${CODEX_HOME:-$HOME/.codex}" "${COPILOT_CONFIG_DIR:-${COPILOT_HOME:-$HOME/.copilot}}" "${CURSOR_CONFIG_DIR:-$HOME/.cursor}" "${HERMES_HOME:-$HOME/.hermes}" "${KILO_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/kilo}" "${KIMI_CONFIG_DIR:-$HOME/.config/agents}" "$HOME/.agents" "${KIMI_CODE_HOME:-$HOME/.kimi-code}" "${OPENCODE_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode}" "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}" "${QWEN_CONFIG_DIR:-$HOME/.qwen}" "${TRAE_CONFIG_DIR:-$HOME/.trae}" "${WINDSURF_CONFIG_DIR:-$HOME/.codeium/windsurf}" "${ZCODE_CONFIG_DIR:-$HOME/.zcode}" "${GROK_AGENTS_HOME:-$HOME/.agents}"; for _h; do _gsd_at "$_h/gsd-core/bin/${_GSD_SHIM_NAME}" && return 0; done; return 1; }; if _gsd_at "${_GSD_RUNTIME_ROOT}/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.claude/gsd-core/bin/${_GSD_SHIM_NAME}" "${_GSD_RUNTIME_ROOT}/.codex/gsd-core/bin/${_GSD_SHIM_NAME}" || _gsd_main; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif _gsd_homes; then gsd_run() { node "$GSD_TOOLS" "$@"; }; elif unset -f gsd_run; _G="$(command -v gsd_run)"; [ -n "$_G" ] && _gsd_id_ok "$_G"; then GSD_TOOLS="$_G"; gsd_run() { "$GSD_TOOLS" "$@"; }; else echo "ERROR: gsd-tools.cjs not found at $GSD_TOOLS and no identity-proving gsd_run is on PATH. Run: npx -y @therocketcode/gsd-core@latest --claude --local" >&2; exit 1; fi; GSD_IDENTITY_STATUS=unverified; _gsd_id_ok gsd_run && GSD_IDENTITY_STATUS=ok; export GSD_IDENTITY_STATUS; [ "$GSD_IDENTITY_STATUS" = ok ] || echo "WARNING: \"$GSD_TOOLS\" did not prove it is @therocketcode/gsd-core - it is either a different package or an @therocketcode/gsd-core older than the runtime-identity verb. See docs/how-to/diagnose-a-foreign-gsd-tools.md" >&2; if [ -n "${CLAUDE_ENV_FILE:-}" ] && [ -n "${GSD_TOOLS:-}" ]; then printf "export PATH='%s':\"\$PATH\"\n" "${GSD_TOOLS%/*}" >> "$CLAUDE_ENV_FILE" 2>/dev/null || true; fi
gsd_run context setup
gsd_run context health
```

- `setup` is not null → something was already decided. Show it in one line and ask whether to change it. If not, stop: a second run changes nothing.
- `problem` is set → the saved choice is damaged. Say so, and ask again from step 3.
- Look for a backup or notes system that already works: a scheduled job, a Git remote for the notes, a rules file that says where knowledge goes, another session that keeps these notes. **If one works, keep it.** Offer only what is missing; never add a second system beside it. Record it, so the reminders work and a failed backup is reported (`--status-file` only if it writes a JSON file with `last_success` and `last_error` dates):

```bash
gsd_run context setup --backup existing --status-file "{status_file}" --reminders on
```

## 2. Existing notes

Skip this step when `health` says there are none.

1. **Untouched copy first:** `gsd_run context archive`. Go on only when it answers `archived`; tell the user where the copy is.
2. Read `gsd-core/workflows/context/modes/check.md` and run its levels 1 and 2.
3. Put each contradiction to the user as one question. If another session owns these notes, it makes the edits, not you.
4. Separate **now** from **history**: one short, dated note on the current state that is overwritten, never appended to. Finished work goes to the note about its topic.

## 3. Where each kind of fact lives

Show this table with the project's real paths, and ask for corrections. Each fact has one home; other places link to it.

| Kind | Home |
|---|---|
| Rules for every session | `CLAUDE.md` / `AGENTS.md` |
| Current state and next step | STATE.md, or one `current-state` note without GSD planning |
| Decisions and why | ADRs or the phase capsule, or one note per decision |
| Lessons and preferences | the agent's memory |
| Open actions | the plan or the issue tracker |

When there are no notes yet, offer a first index and a dated `current-state` note, written from what the user confirms, never from guesses.

Offer one line for the rules file, and add it only on a yes: *"Record a decision or an approval in the notes before acting on it."*

## 4. What may leave this machine

**Name the sensitive notes before asking.** List every file that `health` flagged as `personal-or-internal-data` or `possible-secret`, plus any you know to hold client names, people, costs or security findings: file names and the kind of content, never the values. Then ask with AskUserQuestion (header "Backup"; TEXT_MODE: numbered list):

- **Keep it on this machine**: `--backup local`
- **A private repository**: `--backup private-repo`
- **A separate private repository for this client**: the same, with its own repository
- **No backup**: `--backup none`

Every answer is a good answer, and is recorded so that nobody asks again:

```bash
gsd_run context setup --backup local --reminders on
```

Use `--reminders off` if the user does not want the reminders.

## 5. Private repository (only when chosen)

1. Show the repository's name and account, and its visibility: private. Create it only on a yes, or use the one the user names. Clone it outside the project.
2. Record it, with a short folder name for this project. `--account` is needed only when `gh` has several accounts; the check, the upload and the restore then all use it:

```bash
gsd_run context setup --backup private-repo --repo "{clone_path}" --name "{folder}" --account "{gh_account}"
gsd_run context backup
```

3. The tool refuses to copy when a file may hold a secret or cannot be scanned, and refuses to push when GitHub does not confirm that the remote is private. **Never work around a refusal** by hand, by renaming, or by pushing yourself: show it to the user and fix the cause.
4. **A backup counts only after a restore.** Restore into a new empty folder outside the project, and go on only when the answer is `identical`. Offer to delete that folder afterwards.

```bash
gsd_run context backup --restore-to "{empty_folder}"
```

5. **Schedule**, only on a yes: show `schedule_command` from `gsd_run context setup` and the line you would add to the user's scheduler (hourly is a good default). Add that one line and leave the others as they are. A scheduler has a short `PATH`: make sure `git` and `gh` are on it, run the job once, and check its result. It is silent when nothing changed.

## Finish

Say in a few lines: what was decided, where the notes and the copy are, whether the restore matched, and what was declined. With a backup, the session start warns when it fails or is overdue. Uninstalling GSD removes neither the notes, the backup, nor the scheduled job; say how to remove the job.
