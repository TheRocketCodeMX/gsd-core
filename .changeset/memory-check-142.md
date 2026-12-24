---
type: Added
pr: 148
---

**`/gsd-context check` tells you whether an agent's notes are still sound (#142).** A quick read-only script (`gsd-tools context health`) finds notes missing from the index, broken links, old or undated state, paths that no longer exist, possible secrets (place only, never the value) and a failed backup. It then offers a review for facts that are no longer true and notes that contradict each other, and a resume test: a fresh session says, from the notes alone, what is next and what it may do. It works without `.planning/` and changes nothing until you decide.
