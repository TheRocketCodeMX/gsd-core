---
type: Fixed
pr: 141
---

**Installing on Windows and reinstalling over an existing setup are safer, and the grounding check no longer crashes on a short table.**

- **Windows install into a path with accents or other non-ASCII characters (#100).** The install stopped half way with `EIO` for a home such as `C:\Users\José`, because of a Node.js 22 bug in its folder copy. The installer and `/gsd-surface` no longer use that copy on Windows.
- **A working node path in your hooks stays (#101).** A reinstall replaced `"<node path>" "<hook>.js"` in hook commands and the statusline with GSD's own runner, even when the path worked. It now keeps the command when that node exists on the machine and is not tied to a version manager's temporary path. On Windows this needs Git Bash; without it the hooks still move to PowerShell. `--force-statusline` still replaces the statusline.
- **Opt-in hooks you removed stay removed (#102).** If you delete `gsd-graphify-update.sh`, `gsd-phase-boundary.sh`, `gsd-session-state.sh` or `gsd-validate-commit.sh` from `settings.json`, an update leaves it out and says so. To get it back, uninstall and install again.
- **No false "local patches" after an interrupted install (#102).** Files that already hold the new version are no longer reported as your edits. Edits that the interrupted run backed up are kept and still listed.
- **The grounding check names the problem in a short table (#137).** When `TEST-STRATEGY.md`, `DOMAIN-MODEL.md` or `DESIGN-INVENTORY.md` lacks a column the check needs, the gate fails with the file and the column instead of a stack trace.
