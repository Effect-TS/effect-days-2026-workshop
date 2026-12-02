# Effect Days 2026 workshop: afternoon session

- **Host:** Max
- **Time:** 14:15 to 17:30 (2h 45m active time across two blocks, with a 30m break)
- **Theme:** Setting up an Effect environment with proper guardrails so coding agents build robust, production-grade systems by default.
- **Bridge from morning:** Turns John De Goes's morning session on architectural thinking and software quality principles in Effect into automated backpressure and feedback loops for agents, using one multi-step service across the entire afternoon.

## Learning objectives

By the end of the afternoon session, participants will be able to:

1. **Configure (Apply):** Replace soft markdown instructions with hard static backpressure using tuned Effect Language Service diagnostics and custom lint rules.
2. **Design (Create):** Design Effect services around clean interfaces rather than implementations.
3. **Instrument and diagnose (Apply / Analyze):** Export local Effect spans, logs, and metrics so an agent can diagnose runtime defects that types and unit tests miss.
4. **Build and deploy (Create / Apply):** Convert a multi-step service into a durable `@effect/workflow` and swap its in-memory engine for an `@effect/cluster` runtime layer, verifying execution through tests and activity traces.

---

## Block 1 (14:15 to 15:45, 90m): Building an agent-ready Effect environment

### 14:15 to 14:30 (15m) Lecture: Automated backpressure beats markdown rules

Framed around three problems developers hit with coding agents in bespoke Effect codebases, and the solutions that fix them:

1. **Convention drift and escape hatches:** Codebases are bespoke, agents drift from prose rules in markdown files (`AGENTS.md`, `CLAUDE.md`), and when Effect types push back they reach for escape hatches (`as any`, `Effect.orDie`). **Solution:** Hard static backpressure via tuned Effect Language Service diagnostics (strict rules on, unwanted rules like unstable API off) and custom lint rules that encode team preferences and ban escape hatches.
2. **Non-idiomatic code and stale API usage:** Agents fall back on outdated Effect patterns, while dumping everything into a prompt bloats context. **Solution:** Progressive disclosure of golden patterns and proper API usage using the `AGENT.md` shipped with Effect (which links to Effect's AI docs) alongside concise repo pattern guides, getting canonical patterns into context immediately.
3. **Slow, low-signal iteration loops:** Waiting on slow checks or relying on markdown rules in context wastes turns. **Solution:** Wire formatting, linting, and typechecking with LSP diagnostics into a single fast CLI check (`pnpm check`), giving the agent immediate feedback with far higher signal than prose instructions.

### 14:30 to 14:45 (15m) Lecture: Architecting a service for good patterns and fast tests

- Designing a concrete multi-step service for the workshop app (clean interface boundary, typed errors, swappable `Layer`s / `SqlClient`) so both humans and agents can test it in-process without mocks.

### 14:45 to 15:05 (20m) Exercise 1: Build and test the service

- Wire the service and write fast in-process tests (`TestApp` / `TestClock`) to give the agent a sub-second feedback loop.

### 15:05 to 15:20 (15m) Lecture: Closing the runtime gap with local telemetry

- Where static checks and unit tests stop.
- Instrumenting Effect services (spans, domain attributes, structured logs, metrics) and exporting locally so an agent can query runtime behavior.

### 15:20 to 15:40 (20m) Exercise 2: Runtime telemetry in the agent loop

- Instrument the service and have the agent use local telemetry to diagnose a runtime bug.
- The trace also surfaces a durability flaw in the naive multi-step v1 service (partial failure or duplicate side effects on retry).

### 15:40 to 15:45 (5m) Cliffhanger into break

- Point directly at that trace to set up Block 2: normally teams punt durability in a prototype because it is verbose, but with these guardrails in place you can fix it properly up front.

---

## Break (15:45 to 16:15, 30m)

---

## Block 2 (16:15 to 17:30, 75m): Prototyping properly with durability by default

### 16:15 to 16:30 (15m) Lecture: From fragile v1 to durable by default (`@effect/workflow`)

- Pick up directly from the Block 1 trace.
- Model the multi-step service with `Workflow` and `Activity` against the abstract `WorkflowEngine` interface (fast in-process testing first), with automatic activity spans flowing into Block 1's local telemetry.

### 16:30 to 16:50 (20m) Exercise 3: Migrate the service to a durable Workflow

- Have the agent refactor the Block 1 service into a typed `Workflow` with `Activity` steps, kept on rails by static checks, the in-process test suite, and local telemetry.

### 16:50 to 17:00 (10m) Lecture: Wiring the durable runtime layer (`@effect/cluster`)

- Why Workflows need a durable runtime layer in production.
- How coding to interfaces lets us swap the in-memory `WorkflowEngine` for Effect Cluster (backed by persisted storage / Cloudflare) without changing workflow business logic.

### 17:00 to 17:20 (20m) Exercise 4: Back the Workflow with Effect Cluster

- Wire the Cluster runtime layer into the workshop app with the agent, execute the workflow end-to-end against real persisted storage, and verify execution through local activity traces.

### 17:20 to 17:30 (10m) Closing and Q&A

- Monday-morning checklist tying John's morning architecture principles to the afternoon's agent environment. Hard stop at 17:30.

### Optional (if time permits): Adversarial verification

- Inject a mid-workflow crash and duplicate trigger via a fault-injecting `Layer`.
- Have the agent read the failing tests and activity traces to harden recovery and idempotency.

---

## Open decisions to finalize next

- [ ] Anchor multi-step service in `apps/workshop` that runs through Exercises 1 to 4
- [ ] Local telemetry export format and agent query workflow (e.g. local JSONL/SQLite + CLI vs. local collector)
- [ ] Specific `@effect/cluster` runtime backing for Exercise 4 (e.g. `@effect/platform-cloudflare` / SQL storage)
- [ ] Example custom lint rule(s) to highlight alongside Effect LSP tuning in the opening lecture
