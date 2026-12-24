---
type: Added
pr: 144
---

**Knowledge is saved before a compaction and reread after it (#138).** The calm reminder now also covers the agent's own memory notes and the handoff, and stays silent once they were saved. On Claude Code, the summary is told what to keep, and the agent is asked to reread its state right after a compaction. With autopause on, the reminder comes before the pause. If you back up your memory, set `context_lifecycle.backup_status_file` and a failed or overdue backup is reported when a session starts.
