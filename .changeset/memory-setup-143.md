---
type: Added
pr: 149
---

**`/gsd-context setup` decides where a project's knowledge lives, what may leave the machine, and how it is backed up (#143).** For new and existing projects, with or without `.planning/`. It looks for a system that already works before proposing one, copies existing notes untouched before changing them, and names the sensitive notes before asking about a backup. `gsd-tools context backup` copies notes to a private repository and refuses when a file may hold a secret, when something cannot be scanned, when there are no notes, or when GitHub does not confirm that the remote is private. A restore is compared file by file. The knowledge reminders now also work in projects without `.planning/`.
