# Review access control

GSD checks access in three places. You can also run each one by hand.

## Decide it once

`/gsd-security-strategy` records where the login check sits, which routes are public and why, the test that visits every route, how ownership is checked, and what stops production from starting. On existing code it first lists what can be reached.

## Look for checks that were switched off

```bash
gsd-tools project guards                 # every tracked source file
gsd-tools project guards -- src/app.ts   # only these files
```

It finds access checks that are commented out, and notes such as `TODO: validate session`. Tests are skipped, because they disable guards on purpose. **An empty result does not mean that your routes are protected.** Only a test that visits every route without a session shows that.

## Let the review enforce it

`/gsd-code-review` reads the strategies that apply to the changed files, and the access rules whether or not you have a strategy. A commented-out guard, a new route outside the protected group, an empty list that allows, or a record served without checking its owner blocks the change.

A finding says who can reach the problem, in which environment and under which switch. What cannot be seen from the code is reported as unknown. Reading code proves that a check is missing, not that a system is exposed, and GSD never tries it against a running system.

The rules, with the reason for each: `gsd-core/references/access-rules.md`.
