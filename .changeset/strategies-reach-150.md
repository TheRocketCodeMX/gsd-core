---
type: Added
pr: 153
---

**Strategies now reach existing projects and small tasks (#150).** Any strategy runs on its own in a repository without `PROJECT.md`: it reads the code and the decisions your team already wrote, in any package folder, and never copies or reformats them. Plans must quote the strategy files that exist, `/gsd-quick` receives the ones that apply, `/gsd-onboard` suggests one or two that fit, and `/gsd-audit-milestone` checks whether what each decision recorded as "change when" has happened. You are asked before `.planning/` is committed to a public repository. Three contradictions between strategies are resolved: no staging environment is assumed, sharding is no longer offered as a way to pay less, and every strategy leads to the roadmap.
