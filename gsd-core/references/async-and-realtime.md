# Async Work and Real Time — who waits, who tells whom, and what happens when it fails

One place for work that does not finish inside the request, and for screens that must show changes. Used by `recommend-architecture` (which pattern), `infrastructure-strategy` (where it runs, what it costs), `testing-strategy` (duplicates, order, retries), the plan check and the reviewer. It links to the parts other references own: retry intent in the error contract (`fe-be-seam.md`), one socket feeding the server cache (`frontend-architecture.md`), notifications and the trace id through a broker (`application-telemetry.md`), sagas and outbox between services (`architecture-decision.md`), the idempotency edge (`edge-probe.md`).

## Four questions before any pattern

1. **Who knows first that something changed?** If the other side can tell you (a webhook, an event), do not ask it again and again.
2. **How old may the answer be?** "Real time" is rarely the need. Get a number: 1 second, 1 minute, tomorrow morning.
3. **How much, and how long?** Items per minute at the peak, and the duration of one.
4. **What happens if it is lost, or done twice?** An email twice is annoying, a charge twice is an incident. Ask it like this: *"if the process stops right now, what is lost, and who picks it up?"* Answering fast is not the same as being safe. The order: **save, register the job, answer, process.**

## The ladder for work — start at the top, move down only with a reason

| Rung | Use it when | Move on when |
|---|---|---|
| **In the request** (floor) | It ends within what the person accepts to wait (about 1–2 s), and a failure can be shown to them | It is slower, or it must survive a closed browser or a restart |
| **A schedule** (scheduler → job) | The moment is known: every night, every hour. The delay is acceptable | Each item needs its own moment, retry or state |
| **A queue in the database you already have** (a table with `FOR UPDATE SKIP LOCKED`, or a library over it) | One database, moderate volume. **The job is saved in the same transaction as the data**, so neither exists without the other | Measured load on the database, many consumers, or long waits |
| **A queue service** (cloud tasks or queue; Redis-based if Redis is already there and its data persists) | Volume, pacing towards a slow provider, long retries, several workers | Several independent parts must react to the same fact |
| **Events** (publish/subscribe) | Two or more consumers that the producer should not know | A process with many steps, waits of days and compensations |
| **A workflow engine** | Long processes with people in the middle, where "where is it now?" is a daily question | — |

A step down without its reason is over-engineering: a broker for one consumer, events inside one module, an engine for three steps. **Staying above is under-engineering:** work started after the response with nothing saved (`void send()`, a detached task, `setTimeout`) disappears with the process.

## The ladder for screens

| Rung | Use it when |
|---|---|
| **Refresh on return** (focus, navigation, a button) — floor | The person acts, then looks |
| **Polling with a stated interval** | The answer may be N seconds old, few people look at once, or nobody can notify you |
| **Server-sent events** | The server speaks and the screen listens: progress, notifications, a feed |
| **WebSocket** | Both sides speak often: chat, shared editing, live control |

One connection per tab, feeding the server cache. After a reconnection, **read the state again**: messages sent meanwhile are gone. Check that every proxy and platform in between allows long connections, and for how long; without HTTP/2 a browser opens only six per site, so several tabs of server-sent events block each other.

## Polling is not a sin — unexplained polling is

Correct when the provider cannot notify, or as a **safety net** under a webhook that can be lost. Always with:

- **an interval that follows from question 2**, written next to the code with its reason;
- a **stop condition** (finished, too long, hidden tab) and a growing wait after errors, with some randomness so that all clients do not return together;
- a **cheap answer when nothing changed**: a cursor, a version, "not modified";
- the arithmetic: *clients × requests per hour*, against the provider's limit and the bill.

*Finding:* a repeated request to a system that can notify; an interval without a reason; no stop. **Not a finding:** a countdown or clock on the screen, a token renewed before it expires, a health check, a scheduled job with its reason.

## What every background job has — no exceptions

1. **Safe to run twice.** Queues, schedulers and webhooks may all deliver the same thing twice, and out of order. The job checks a key (the event's id, or the business fact: "invoice 42 sent") saved **in the same transaction** as its effect. For an outside provider, send it an idempotency key.
2. **Retries that end:** growing wait, randomness, a maximum. Do not retry what cannot succeed (a validation error).
3. **A place for the failed ones, with an owner.** Someone sees them, can read why, and can run them again. A failed-jobs table nobody opens is data loss in slow motion.
4. **A time limit** shorter than the platform's, and a lock or lease that expires if the worker dies.
5. **An alert on delay,** not only on errors: *age of the oldest waiting job*. A worker that stopped produces no errors at all.
6. **The outbox** when it writes data and also tells another system: save the message in the same transaction, send it afterwards. Otherwise a crash in between loses one of the two.
7. **A webhook answers fast:** check the signature, save it, return success, then work.

## Cost

Compare for the real volume: a function per event, a worker that sleeps, or a small server always on, which sometimes wins. Add what is easy to forget: idle minimum instances so that a worker can listen, and a queue that polls the database all night. Platforms that give CPU only during a request stop work left behind after the response.

**Limits belong to the platform where they were chosen.** After a move, look for every number that was born there: the time to shut down after the stop signal (10 s on Cloud Run services, 30 s by default on ECS with Fargate, up to 120), the request limit, memory, and the tests that repeat them.

## Tests

- Deliver the same message **twice**: one effect. Deliver two **out of order**: the final state is right.
- Kill the worker in the middle: the job comes back and ends once.
- Make the provider fail: the retries stop, and the job appears where its owner looks.
- Control the clock and the queue. Never `sleep` until it is done.

## Record

In the ADR, one line per flow: `[flow] · [rung] · because [volume, delay, reason] · key [what makes it safe twice] · failed jobs seen by [owner]`.

*Sources, checked 2026-12-24: [PostgreSQL `SKIP LOCKED`](https://www.postgresql.org/docs/current/sql-select.html) ("to avoid lock contention with multiple consumers accessing a queue-like table"); [MDN server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) (six connections per browser and domain without HTTP/2); [Cloud Run CPU](https://docs.cloud.google.com/run/docs/configuring/cpu-allocation) ("only allocated during request processing" by default) and [WebSockets](https://docs.cloud.google.com/run/docs/triggering/websockets) (subject to the request timeout, 60 minutes at most); duplicates in [Cloud Tasks](https://docs.cloud.google.com/tasks/docs/common-pitfalls), [Cloud Scheduler](https://docs.cloud.google.com/scheduler/docs/overview) and [SQS standard queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html); [Cloud Run container contract](https://docs.cloud.google.com/run/docs/container-contract) and [ECS `stopTimeout`](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_ContainerDefinition.html) (time to shut down, checked 2026-12-25); [Stripe webhooks](https://docs.stripe.com/webhooks) (repeated, out of order, answer 2xx first); [transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) (the relay may publish more than once). The 1–2 s and the rungs' thresholds are GSD's own heuristics.*
