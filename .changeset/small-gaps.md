---
type: Fixed
pr: 166
---

**Small gaps found while closing old issues.**

- **`gsd-tools context verify` also checks facts added later (#47):** scout corrections, seed refreshes and curated layers were skipped, so an outdated fact there went unnoticed.
- **`/gsd-recommend-architecture --auto` no longer stops at the approval (#21).** It writes the decision marked for your review.
- **Shipping accepts a library's certification result (#62)**, `N/A — no user-facing surface`, instead of calling it malformed.
- **No stray file blocks a ship (#70):** GSD's temporary files are excluded in Git's local settings instead of a new `.planning/.gitignore`, and the CI/CD strategy skips the roadmap check when there is no roadmap yet.
