# Async work and real time

GSD decides in one place how work runs outside the request and how a screen learns that something changed.

**It starts from four questions:** who knows first that something changed, how old the answer may be, how much and how long, and what happens if it is lost or done twice. The answers choose the step. For work: in the request, a schedule, a queue in the database you already have, a queue service, events, a workflow engine. For screens: refresh on return, polling, server-sent events, WebSocket. Each step up needs its own reason, and staying too low is a defect as well.

**Polling is fine when it is explained.** It is right when the other side cannot notify, or as a safety net under a webhook. It then has an interval with a reason, a stop, and a growing wait after errors. The review flags polling without them, and leaves alone countdowns, token renewal and health checks.

**Every background job** is safe to run twice, stops retrying, shows its failures to an owner, and has an alert on delay, because a worker that stopped produces no errors.

`/gsd-recommend-architecture` records one line per flow. The plan check and `/gsd-code-review` enforce it, with or without a strategy. The full text: `gsd-core/references/async-and-realtime.md`.
