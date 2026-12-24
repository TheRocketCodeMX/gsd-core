---
type: Added
pr: 161
---

**One place to decide async work and real time (#157).** Four questions choose the step, from work inside the request to a queue in your own database, a queue service or events, and from refreshing a screen to WebSockets. Polling is accepted when it has an interval, a reason and a stop, and flagged when it does not. Every background job must be safe to run twice, stop retrying and show its failures to an owner. The architecture strategy records one line per flow, and the plan check and code review enforce it. The share of tests that a normal change affects is now a trigger to review module boundaries.
