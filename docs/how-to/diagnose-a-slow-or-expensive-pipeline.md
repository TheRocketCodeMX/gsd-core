# Diagnose a slow or expensive pipeline

Start from the symptom, not from a guess.

1. Measure:

   ```bash
   gsd-tools project ci-health               # this repository
   gsd-tools project ci-health owner/name    # another one you can see
   ```

   It needs `gh`, signed in, and only reads. For the last 60 merged changes it tells you the state of the checks **at the moment of the merge**, then the minutes per change and per step, the runs that repeat the same change, and how long the main branch stayed red. It also lists what it cannot measure.

2. Find the cause:

   ```text
   /gsd-cicd-strategy --diagnose releases keep going out red
   ```

   The cause may be in another strategy. A slow pipeline can come from the architecture (one file that most tests depend on), and a high bill from many short jobs that each round up to a minute.

3. Change one thing, and measure again.

## Before you add tests

If changes are merged while the checks are still running, more tests add cost and no safety. Make the check required first. The rules that keep a suite from growing without limit are in `gsd-core/references/test-strategy.md`, under "Smarter, not more".
