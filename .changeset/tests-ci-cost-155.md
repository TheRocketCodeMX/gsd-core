---
type: Added
pr: 161
---

**From a slow, red or expensive pipeline to the decision that causes it (#155).** `gsd-tools project ci-health` measures, from GitHub's own records, whether changes are merged before their checks finish, how many minutes each change costs and in which step, and how many runs repeat the same change. `/gsd-cicd-strategy --diagnose` starts from that and may end in another strategy. The test strategy explains why suites grow and how to stop it: extend before adding, never test every combination, give characterisation tests an end date, remove only with proof, and run what is affected with everything on the main branch. The CI/CD strategy adds one full run per change, a budget per repository with several people alerted, and GitHub's current allowance, which is now an amount of money.
