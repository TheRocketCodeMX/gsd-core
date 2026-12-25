---
type: Changed
pr: 170
---

**A change is finished when it runs everywhere (#169).**

- **`/gsd-cicd-strategy` records every installation:** which branch it runs, what was tested before, and where it says its version. A fix is done when each of them answers with the new one. It also records who may release in an emergency, and with what proof.
- **`/gsd-recommend-architecture` asks how many copies of the product exist.** One copy per customer means that every fix is repeated in each.
- **The testing strategy asks who sees the result of each important rule,** and wants one test that enters as the user does. A fallback that is always used is reported as a hidden failure.
- **Background work:** save first, then answer. Limits such as the time to shut down are looked at again when the platform changes.
- **`gsd-tools project ci-health` shows the dates it covers,** and says when they are too few days to decide on.
