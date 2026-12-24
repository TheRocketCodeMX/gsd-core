# Use a strategy on an existing project

You can take one strategy without adopting the whole planning flow. No `PROJECT.md` is needed.

1. See what the repository already records:

   ```bash
   gsd-tools project strategies
   ```

   It lists GSD strategy files, decision logs (`adr`, `decisions`, `rfcs` and similar folders, in any package), documents such as `ARCHITECTURE.md`, OpenSpec specs, and agent rules files. It only reads.

2. Run the strategy you need, for example `/gsd-testing-strategy`, `/gsd-security-strategy`, `/gsd-cicd-strategy` or `/gsd-recommend-architecture`. It assesses what exists and proposes an evolution. `/gsd-onboard` suggests one or two that fit.

3. The result goes to `.planning/`. In a public repository you are asked before it is committed, because a strategy can reveal security gaps, infrastructure or costs.

## Your decision log stays yours

An accepted decision counts as made. GSD reads and links it; it never copies, renumbers or reformats it. If a recommendation contradicts one, you see both and decide. `/gsd-recommend-architecture` offers a new record in your log and your format, and writes it only if you agree.

## What happens next

- Plans must quote the strategy files that exist, and `/gsd-quick` receives the list of files that apply.
- `/gsd-audit-milestone` checks whether what each strategy recorded as "change when…" has happened. It is advisory.
- An empty repository is still sent to `/gsd-new-project`.
