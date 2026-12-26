# Access Rules — how "deny by default" is built, proven and reviewed

Read by `security-strategy` (to decide), `gsd-planner` through SECURITY-STRATEGY.md, `gsd-security-auditor` and `gsd-code-reviewer` (to enforce). `security-posture.md` says *what* must hold; this says *how* it fails in practice, and the check that catches it. Each rule comes from a real incident, repeated across languages.

## The rules

1. **The login check sits on the group, not on each route.** One layer covers the whole router; public routes are mounted apart, on purpose. When each handler must remember to check, one forgets. *Finding:* a non-public route whose protection depends on its own handler, while others do the same.
2. **Public routes are a short list, each with its reason** (health, login, signed webhooks). It lives in SECURITY-STRATEGY.md and in the test of rule 3. A route is private until it is on the list.
3. **A test visits every registered route without a session and expects a refusal**, except the list. It reads the routes **from the router itself**, never from a hand-written copy, so a new open route breaks the build. This is the one test that keeps rule 1 true.
4. **A session is not a permission.** Every route that takes an id checks that the record belongs to the caller. *Test:* user A asks for user B's record, and gets the same answer as for one that does not exist.
5. **Empty or failed means no.** An empty permission list, a failed read, a missing setting or an unknown role **denies**. *Finding:* `if (allowed.length && !allowed.includes(x)) deny`, or a `catch` that continues.
6. **Protection that switches itself off must not start.** If encryption, signature checks or login depend on a setting, production refuses to start without it. Logging an error and going on is a silent opening.
7. **A commented-out guard is an open door.** So is `TODO: validate session`. Blocking, never a style note. `gsd_run project guards` finds them; a scanner that counts comments as code reports protection that is not there.
8. **Files are the exception that stays open.** An image tag or a new tab does not send the token. Either fetch the file with the session and show it locally with a fixed type, or use a signed link that lasts minutes and names one file. Never serve an uploaded HTML or SVG as a page. A long random id is not protection.
9. **What exists only for a demonstration does not exist in production.** Demo pages, sample users and simulators hang from one environment switch that is off unless set, with a test that production answers 404. Never let a demo ask for real card data or passwords, whatever it keeps.

## When you add a protection

- **List its twins:** another route, another language, another environment, the "replace" next to the "upload". Protect them all, or write down which are missing.
- **Test it together with the others, with the real parts running.** Two good fixes can cancel each other: one that reads every body as JSON breaks the signature check of the other.

## Existing systems: list first, then judge

Before proposing anything, list what can be reached: routes, file links, dashboards, storage buckets, databases and admin tools, in **every** environment. For each finding state:

- **who can reach it** (anyone, any logged-in user, staff), and **from where**;
- **in which environment**, and **under which switch or configuration**;
- **what data is behind it.** Look at the data, not at the name: a "test" environment with real documents is production.

Before a long list of fixes for something nobody uses, ask whether it should exist (`retiring-a-project.md`): turning it off is the best fix.

That decides the urgency. What cannot be seen from the code is **unknown**, never "safe". Reading code proves a missing check; it does not prove that a system is exposed. Say which of the two you did. **Never try it against a running system** without the owner's explicit permission.

A finding in a live system goes to the user first, in private. Never into a public issue, commit or PR.

## Replacing a leaked key — in this order

1. Find **who uses it**: configuration, open sessions, scheduled jobs, network logs.
2. Create a **second** key or user. Do not touch the first.
3. Move each user to it, and check each one works.
4. Confirm that nothing uses the old one any more.
5. Block it, watch, then delete it.

Removing the key from the code is not enough: it stays in the history and in every copy. One database user per application makes steps 1 and 4 possible.

## Scale

An internal tool with one role needs rules 1 to 3 and 5: one layer, a short list and one test. Rules 4, 8 and 9 start with the first record or file that belongs to somebody, or the first demo. None of this needs a policy engine.
