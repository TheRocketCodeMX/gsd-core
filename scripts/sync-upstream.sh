#!/usr/bin/env bash
#
# Re-apply the @therocketcode fork rebrand over files touched by an upstream cherry-pick.
#
# Why: cherry-picking from `upstream` (open-gsd/gsd-core) reintroduces the upstream
# coordinate (@opengsd/gsd-core, open-gsd/gsd-core, the cache slug, the encoded npm badge).
# This script rewrites all six forms back to ours in one pass. The legacy migration package
# refs (the get-shit-done-* and gsd-sdk packages under the old scope) are NOT touched — the gsd-allow-legacy-name
# patterns only match the gsd-core coordinate, so install-migration code is preserved.
#
# Usage:
#   git fetch upstream --tags
#   git cherry-pick <sha>                 # resolve content conflicts, keep ours for branding
#   ./scripts/sync-upstream.sh [file ...] # rebrand specific files, or the whole tree if no args
#
# After running:
#   npm run generate:identity && npm run build:lib && \
#   npm run test:unit && npm run check:identity-drift && npm run lint
#
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

rebrand() {
  sed -i \
    -e 's#@opengsd/gsd-core#@therocketcode/gsd-core#g' \
    -e 's#@opengsd\\/gsd-core#@therocketcode\\/gsd-core#g' \
    -e 's#open-gsd/gsd-core#TheRocketCodeMX/gsd-core#g' \
    -e 's#open-gsd\\/gsd-core#TheRocketCodeMX\\/gsd-core#g' \
    -e 's#opengsd-gsd-core#therocketcode-gsd-core#g' \
    -e 's#%40opengsd%2Fgsd-core#%40therocketcode%2Fgsd-core#g' \
    -e 's#@open-gsd/maintainers#@TheRocketCodeMX/maintainers#g' \
    "$@"
} # FORK: added in Phase 2 — .secretscanignore owner form (@open-gsd/maintainers → @TheRocketCodeMX/maintainers)

# FORK: align-1.19.0 (matrix119-A F6) — upstream-attribution paths are never rebranded.
# docs/research/ holds upstream's own evidence documents: measurements of open-gsd/gsd-core
# (npm dist-tags, PR/issue numbers, branch protection, Actions spend). Rewriting their
# coordinates made them state upstream's facts as the fork's. They stay upstream-identical.
# #134: README.md and the fork guide are fork-written and must name upstream ("this is a fork of ...").
ATTRIBUTION_KEEP_RE='^(\./)?(docs/research/|README\.md$|docs/MAINTAINING-FORK\.md$)'
keep_attribution() {
  local f
  for f in "$@"; do
    if [[ "$f" =~ $ATTRIBUTION_KEEP_RE ]]; then
      echo "Skipped (upstream attribution, never rebranded): $f" >&2
    else
      printf '%s\n' "$f"
    fi
  done
}

if [ "$#" -gt 0 ]; then
  mapfile -t files < <(keep_attribution "$@")
  if [ "${#files[@]}" -gt 0 ]; then rebrand "${files[@]}"; fi
  echo "Rebranded ${#files[@]} file(s)."
else
  # whole tree: text files only, excluding reference clones / deps / git.
  # FORK: added in Phase 2 — exclude this script itself: its own sed patterns contain the
  # upstream coordinate and a whole-tree pass would rewrite them into no-ops (self-clobber).
  mapfile -t candidates < <(grep -rIlE 'opengsd|open-gsd' \
    --exclude-dir=_reference --exclude-dir=node_modules --exclude-dir=.git \
    --exclude=sync-upstream.sh . || true)
  mapfile -t files < <(keep_attribution "${candidates[@]}")
  if [ "${#files[@]}" -gt 0 ]; then
    rebrand "${files[@]}"
    echo "Rebranded ${#files[@]} file(s) across the tree."
  else
    echo "Nothing to rebrand."
  fi
fi

# package.json identity (name/author/repo) is ours by convention — verify it didn't drift back:
name="$(node -p "require('./package.json').name" 2>/dev/null || echo '')"
if [ "$name" != "@therocketcode/gsd-core" ]; then
  echo "WARNING: package.json name is '$name' (expected @therocketcode/gsd-core) — fix it before publishing." >&2
fi

# FORK: align-1.20.0 — the maintainer list (.github/MAINTAINERS, upstream #5607) is fork identity.
# The rebrand above only rewrites coordinates, never logins, so an upstream merge can bring
# upstream's maintainers back. Every login there must be a fork CODEOWNERS owner
# (tests/fork-delta-manifest.test.cjs pins the same rule).
if [ -f .github/MAINTAINERS ] && [ -f .github/CODEOWNERS ]; then
  foreign="$(node -e '
    const fs = require("fs");
    const { parseMaintainers } = require("./scripts/reviewed-or-maintainer-policy.cjs");
    const owners = new Set(fs.readFileSync(".github/CODEOWNERS", "utf8").split(/\r?\n/)
      .filter((l) => !/^\s*(#|$)/.test(l))
      .flatMap((l) => l.trim().split(/\s+/).slice(1))
      .filter((t) => t.startsWith("@") && !t.includes("/"))
      .map((t) => t.slice(1).toLowerCase()));
    const { logins } = parseMaintainers(fs.readFileSync(".github/MAINTAINERS", "utf8"));
    process.stdout.write([...logins].filter((l) => !owners.has(l)).join(" "));
  ' 2>/dev/null || echo "(unreadable)")"
  if [ -n "$foreign" ]; then
    echo "WARNING: .github/MAINTAINERS lists non-fork login(s): $foreign — keep only the fork maintainers (FORK-DELTA identity row)." >&2
  fi
fi

echo ""
echo "Next: npm run generate:identity && npm run build:lib && npm run test:unit && npm run check:identity-drift && npm run lint"
