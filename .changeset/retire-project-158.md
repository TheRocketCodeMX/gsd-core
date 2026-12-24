---
type: Added
pr: 161
---

**`/gsd-infrastructure-strategy --retire` closes a project on purpose, in an order that leaves no door open (#158).** It first asks whether the project should end, from its real use, changes, cost, exposure and owner. Then it lists everything that belongs to it, not only the code, and plans eight steps: the copy is restored before anything is deleted, deployments stop before servers, and internet names go before addresses are given back. GSD deletes nothing: a person runs each irreversible step.
