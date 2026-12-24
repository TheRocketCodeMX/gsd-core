# From a Symptom to the Decision that Causes It

The strategies run forward: domain, architecture, security, tests, infrastructure, CI/CD. A problem shows up at the end of that line, and its cause is often at the start. Read by `/gsd:cicd-strategy --diagnose` and `/gsd:testing-strategy --tune-up`.

**Start from one measured fact**, never from the suspicion. In a real case the obvious suspect for a 75-minute pipeline (types checked twice) was wrong; the causes were a file that 57 % of the tests depended on, a 10-second test that dragged three minutes of preparation, and a secret scan over the whole history on every change.

## 1. Measure

```bash
gsd_run project ci-health            # or: gsd_run project ci-health owner/name
```

It reads GitHub's records and answers three questions that look alike: is there a gate, where do the minutes go, how many runs repeat the same change. Without GitHub, take the same numbers from the CI system by hand. Say what you could not measure.

## 2. Follow the fact

| Measured | It usually is not | Look at | Strategy to reopen |
|---|---|---|---|
| Changes merged while checks run, or red | Missing tests | Whether the check is **required**, and whether the wait is bearable: people skip a slow gate | CI/CD (the gate), then tests (its length) |
| The main branch stays red for many runs | A hard bug | Who is told, and who must fix it. Often one outdated test | CI/CD (owner of red), tests (brittle assertion) |
| One step takes most of the time | The tests in it | Its **preparation**: dependencies compiled again on every run, containers, installation, downloads. Read the log: does the cache really hit? | Infrastructure or CI/CD (cache, image), tests (level) |
| Time grows with every phase | Slow tests | Tests that are only added: duplicates, combinations, characterisation tests that were never retired | Tests |
| One changed file affects most tests | The test runner | The file: everything depends on it | **Architecture** (module boundaries) |
| Many repeats of the same change | Developers pushing too much | Merges from the main branch to stay "up to date"; a full run on every push of unfinished work; checks that could have run locally | CI/CD (one full run per change) |
| Many billed minutes, little run time | An expensive runner | Short jobs: each one rounds up to a minute | CI/CD (join jobs) |
| Changes merged within minutes | Lack of review tools | There is no moment between the change and the release | CI/CD (the gate), team agreement |
| Something for demos reachable in production | A missing check on one page | The demo lives inside the product with no environment switch | Architecture, security |
| The bill rises and nothing else changed | The provider's prices | Scheduled runs, stored artifacts, an always-on environment | CI/CD, infrastructure |

The table is a starting point. **Confirm the cause with a second fact** before you propose anything: change one thing, or find a run where it was different.

## 3. Propose

One card per cause, at most three, the one that moves the number most first:

```
Fact:      [what was measured, with the number]
Cause:     [the decision or its absence, and the second fact that confirms it]
Change:    [the smallest one]
Moves:     [what it improves, by how much] · Costs: [what gets worse, here or in another strategy]
Reopens:   [strategy, and the line of it that changes]
Check:     [the same measurement, and when]
```

Also say **what is already right** and should stay. When the numbers are fine, say so and stop.

## What each strategy measures, and what it can reopen

| Strategy | Its number | Can reopen |
|---|---|---|
| Architecture | Share of tests affected by one changed file; modules that change together | Tests, CI/CD |
| Security | Routes without a session test; findings that came back | Architecture (where the check sits), tests |
| Tests | Time, count, faults caught, behaviours that escaped | Architecture, CI/CD |
| Infrastructure | Load against the rung; cost; last restore test | Architecture, CI/CD |
| CI/CD | Merged green / running / red; minutes per change; repeats | Tests, architecture, infrastructure |
