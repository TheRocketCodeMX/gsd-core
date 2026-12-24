---
type: Added
pr: 156
---

**Access control is decided once, tested on every route and enforced in review (#154).** The security strategy now records where the login check sits, the short list of public routes with a reason each, and the test that visits every route. The code reviewer reads every strategy that applies to a change, not only the architecture and frontend ones, and blocks a commented-out guard, a route outside the protected group, an empty list that allows, and a record served without checking its owner. `gsd-tools project guards` finds access checks that were commented out or left as a TODO. Findings say who can reach the problem and under which switch. The infrastructure strategy adds database backups that were restored at least once, log retention as a decided number, and one database user per application.
