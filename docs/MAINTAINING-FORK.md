# Maintaining this fork

This repository, published as **`@therocketcode/gsd-core`**, is an enhanced fork of [`open-gsd/gsd-core`](https://github.com/open-gsd/gsd-core) (MIT). It started from upstream v1.4.0 and merges each upstream release in full.

## Where things are written down

| Question | Document |
|---|---|
| What does the fork change, file by file? | [FORK-DELTA.md](FORK-DELTA.md), checked in CI against `FORK-PATCHES.json` |
| How do we bring in an upstream release? | [upstream-realignment-runbook.md](upstream-realignment-runbook.md) |
| Which branches do we use? | [branching.md](branching.md) |
| How do we publish? | The runbook's *Release* section, and [RELEASING.md](RELEASING.md) |

## Bringing in upstream changes

**Merge a release tag. Never cherry-pick, squash or rebase it.** The merge keeps upstream as a recorded ancestor, so the next merge only shows what is new. The runbook has every step.

Fetch upstream tags under a prefix, because this repository has older tags with the same names:

```bash
git fetch https://github.com/open-gsd/gsd-core.git refs/tags/vX.Y.Z:refs/tags/upstream-vX.Y.Z
```

Never push to upstream.

## Names we replace

`scripts/sync-upstream.sh` rewrites these after a merge:

| Upstream | Ours |
|---|---|
| `@opengsd/gsd-core` (npm package) | `@therocketcode/gsd-core` |
| `open-gsd/gsd-core` (repository) | `TheRocketCodeMX/gsd-core` |
| `opengsd-gsd-core` (cache name) | `therocketcode-gsd-core` |

It leaves three places alone, because they must name upstream: this page, `README.md` and `docs/research/`.

The legacy packages `@opengsd/get-shit-done-redux`, `@opengsd/get-shit-done-classic` and `@opengsd/gsd-sdk` also keep their names: the installer uses them to migrate old installs.
