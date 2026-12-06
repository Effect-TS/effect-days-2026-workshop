# Effect Days 2026 workshop: afternoon session

![Agent-Ready Effect: the afternoon workshop](../../assets/afternoon-banner.svg)

Session plan for presenters and contributors working on "Agent-Ready Effect", the afternoon workshop.

- **Host:** Max
- **Time:** 14:15 to 17:30 (2h 45m active time across two blocks, with a 30m break)
- **Theme:** Setting up an Effect environment with proper guardrails so coding agents build robust, production-grade systems by default.
- **Bridge from morning:** Turns John De Goes's morning session on architectural thinking and software quality principles in Effect into automated backpressure and feedback loops for agents, using one multi-step service across the entire afternoon.

## Files in this folder

- [timed-poll.md](./timed-poll.md): Specification for the Timed Poll service built across Exercises 1 to 4.
- [branches.md](./branches.md): Demo and exercise branches, their bases, and expected check results.
- [lectures/3-telemetry.md](./lectures/3-telemetry.md): Slide-by-slide outline, visuals, and design decisions for Lecture 3.
- [lectures/4-durable-workflows.md](./lectures/4-durable-workflows.md): Slide-by-slide outline and visual options for Lecture 4 (draft).
- [lectures/5-durable-runtime.md](./lectures/5-durable-runtime.md): Slide-by-slide outline, visual options, and the engine decision for Lecture 5 (outline).
- [exercises/1-timed-poll.md](./exercises/1-timed-poll.md): Participant handout for Exercise 1.
- [exercises/2-telemetry.md](./exercises/2-telemetry.md): Participant handout for Exercise 2.
- [exercises/3-workflow.md](./exercises/3-workflow.md): Participant handout for Exercise 3.
- [exercises/4-cluster.md](./exercises/4-cluster.md): Participant handout for Exercise 4.

## Learning objectives

By the end of the afternoon session, participants will be able to:

1. **Configure (Apply):** Pair fast static backpressure with focused, high-signal context to keep coding agents on track.
2. **Design (Create):** Design Effect services around clean interfaces rather than implementations.
3. **Instrument and diagnose (Apply / Analyze):** Export local Effect spans, logs, and metrics so an agent can diagnose runtime defects that types and unit tests miss.
4. **Build and deploy (Create / Apply):** Convert a multi-step service into a durable `@effect/workflow` and swap its in-memory engine for an `@effect/cluster` runtime layer, verifying execution through tests and activity traces.

---

## Block 1 (14:15 to 15:45, 90m): Building an agent-ready Effect environment

### 14:15 to 14:30 (15m) Lecture: Automated backpressure beats markdown rules

Framed around three problems developers hit with coding agents in bespoke Effect codebases, and the solutions that fix them:

1. **Convention drift and escape hatches:** Codebases are bespoke, agents drift from prose rules in markdown files (`AGENTS.md`, `CLAUDE.md`), and when Effect types push back they reach for escape hatches (`as any`, `Effect.orDie`), or switch the check off. **Solution:** Hard static backpressure via tuned Effect Language Service diagnostics (strict rules on, unwanted rules like unstable API off) and custom lint rules that encode team preferences and ban escape hatches. Govern the remaining escape hatch, suppression: every disabled check states its reason, and a human reviews any new one.
2. **Non-idiomatic code and stale API usage:** Agents guess at Effect APIs from training data and web snippets, while dumping everything into a prompt bloats context. Some libraries, Effect included, ship their TypeScript source and agent guides (`AGENTS.md`, AI docs) in the npm package, but most don't, and agents often skip gitignored `node_modules`. **Solution:** Give the agent the real source, independent of how each package is published. Vendor Effect (and other key dependencies) into `.repos/` with `git subtree`, pinned to the installed version, and point `AGENTS.md` at it as read-only reference material (start with `.repos/effect/LLMS.md`). Keep the repo's own guidance short and routed: `AGENTS.md` names which pattern guide or example file to read for each area, so canonical patterns reach context only when needed.
3. **Slow, low-signal iteration loops:** Waiting on slow checks or relying on markdown rules in context wastes turns. **Solution:** Wire formatting, linting, and typechecking with LSP diagnostics into a single fast CLI check (`pnpm check`), giving the agent immediate feedback with far higher signal than prose instructions. Write each failure so it names the fix, which makes the error message the most precisely timed context the agent gets.

Close with the layered model: types and LSP, then lint, then fast tests, then review (an AI reviewer checking changed lines against the same guides the agent reads, then a human). Anything a machine can check moves down into types or lint; prose is left for judgment calls.

**Live demo (end of Lecture 1, about 5m):** a tour of the repo showing each piece from the lecture (`AGENTS.md` routing, `.repos/`, the Effect Language Service config, the oxlint preset, `pnpm check`, CI), then the `demo/lsp-bugs` branch: five bugs planted in the existing `PresenterTokens` service, all of which plain TypeScript accepts. Show `pnpm typecheck` passing, `pnpm lint` failing on each bug, the Effect rules switched off and on (in oxlint and in the type check), and the diagnostics CLI's `pretty`, `json` and `github-actions` output. The step-by-step script is in the speaker notes of the "Live demo" slide, the last slide before Lecture 2. The demo doesn't fit in the 15m slot yet, so Lecture 1 needs trimming or the schedule needs rebalancing.

### 14:30 to 14:45 (15m) Lecture: Architecting a service for good patterns and fast tests

- Designing a concrete multi-step service for the workshop app (clean interface boundary, typed errors, swappable `Layer`s / `SqlClient`) so both humans and agents can test it in-process without mocks.
- The service is the [Timed Poll](./timed-poll.md). The lecture introduces its interface, its errors and its `ResultsSink` dependency, so Exercise 1 can start straight away.
- Opens with two sequence diagrams: today's flow, where a Facilitator has to come back and close a Poll by hand, then the Timed Poll that takes over that job.
- Thesis: a service's type is its contract, and every dependency in it is a seam you can swap. Three concepts, each one a skill Exercise 1 needs:
  1. **The contract:** `PollTimerShape` and `ResultsSink` as `Context.Service`s with nothing in `R`. Their tagged errors are covered in the speaker notes, not on a slide of their own. A second slide uses `PollTimer` from a Facilitator endpoint before anything implements it: `R` records the requirement, and the compiler only asks for a layer where the effect is run.
  2. **Requirements live in the layer:** a small generic `Signup` example, not app code: the dependencies move out of the method's `R` into the layer constructor, and the layer's type carries them instead.
  3. **Swap the seams:** the `TestApp` harness (real middle, fake edges), shown as a plugboard where the production edges unplug and the test edges plug into the same sockets, and `TestClock` (time is a seam too), shown as a fast-forward scrubber over the Presenter Token's 24-hour lifetime rather than code.
- The trace slide moved to open Lecture 3.
- The slides show the Timed Poll's interface and errors (they're on the starter branch) but never its implementation or tests: those are the exercise. Implementation and test patterns come from code already in the app.

### 14:45 to 15:05 (20m) Exercise 1: Build and test the service

- Wire the service and write fast in-process tests (`TestApp` / `TestClock`) to give the agent a sub-second feedback loop.
- Participants build the [Timed Poll](./timed-poll.md#exercise-1-build-and-test-the-service-20m) on `exercise/1-timed-poll`. The branch fails typecheck until they implement `PollTimer.layer`; then they add a logging `ResultsSink` and fill in five `it.todo` tests.
- The deck has a kickoff title slide, an instructions slide with the commands, files and what "done" looks like for each step, and a discussion slide for the last 5 minutes: four prompts (the contract, the seams, time, the bonus) and a teaser for Exercise 2.
- Participant handout: [exercises/1-timed-poll.md](./exercises/1-timed-poll.md).

### 15:05 to 15:20 (15m) Lecture: Closing the runtime gap

- Where static checks and unit tests stop.
- Instrumenting Effect services (spans, domain attributes, structured logs, metrics) so the telemetry is useful to an agent, not just to a person reading a dashboard: queryable locally while developing, and in production when that's where the bug is.
- Slide-by-slide outline, visuals and the handoff into Exercise 2: [lectures/3-telemetry.md](./lectures/3-telemetry.md).

### 15:20 to 15:40 (20m) Exercise 2: Runtime telemetry in the agent loop

- Instrument the service and have the agent use local telemetry to diagnose a runtime bug.
- The trace also surfaces a durability flaw in the naive multi-step v1 service (partial failure or duplicate side effects on retry).
- Participant handout: [exercises/2-telemetry.md](./exercises/2-telemetry.md).

### 15:40 to 15:45 (5m) Cliffhanger into break

- Point directly at that trace to set up Block 2: normally teams punt durability in a prototype because it is verbose, but with these guardrails in place you can fix it properly up front.

---

## Break (15:45 to 16:15, 30m)

---

## Block 2 (16:15 to 17:30, 75m): Prototyping properly with durability by default

### 16:15 to 16:30 (15m) Lecture: From fragile v1 to durable by default (`@effect/workflow`)

- Pick up directly from the Block 1 trace.
- Model the multi-step service with `Workflow` and `Activity` against the abstract `WorkflowEngine` interface (fast in-process testing first), with automatic activity spans flowing into Block 1's local telemetry.
- Slide-by-slide outline and visual options: [lectures/4-durable-workflows.md](./lectures/4-durable-workflows.md).

### 16:30 to 16:50 (20m) Exercise 3: Migrate the service to a durable Workflow

- Have the agent refactor the Block 1 service into a typed `Workflow` with `Activity` steps, kept on rails by static checks, the in-process test suite, and local telemetry.
- Participant handout: [exercises/3-workflow.md](./exercises/3-workflow.md).

### 16:50 to 17:00 (10m) Lecture: Wiring the durable runtime layer (`@effect/cluster`)

- Why Workflows need a durable runtime layer in production.
- How coding to interfaces lets us swap the in-memory `WorkflowEngine` for Effect Cluster (backed by persisted storage / Cloudflare) without changing workflow business logic.
- Slide-by-slide outline, visual options and the handoff into Exercise 4: [lectures/5-durable-runtime.md](./lectures/5-durable-runtime.md).

### 17:00 to 17:20 (20m) Exercise 4: Back the Workflow with Effect Cluster

- Wire the Cluster runtime layer into the workshop app with the agent, execute the workflow end-to-end against real persisted storage, and verify execution through local activity traces.
- Participant handout: [exercises/4-cluster.md](./exercises/4-cluster.md). Branches: `exercise/4-cluster` and `exercise/4-cluster-solution` (see [branches.md](./branches.md)).

### 17:20 to 17:30 (10m) Closing and Q&A

- Monday-morning checklist tying John's morning architecture principles to the afternoon's agent environment. Hard stop at 17:30.

### Optional (if time permits): Adversarial verification

- Inject a mid-workflow crash and duplicate trigger via a fault-injecting `Layer`.
- Have the agent read the failing tests and activity traces to harden recovery and idempotency.

---

## Open decisions to finalize next

- [x] Anchor multi-step service in `apps/workshop` that runs through Exercises 1 to 4: the [Timed Poll](./timed-poll.md)
- [x] Lecture 2 content and slides (first draft)
- [x] Track the demo and exercise branches in [branches.md](./branches.md)
- [x] Exercise 1 starter branch (`exercise/1-timed-poll`) and reference solution (`exercise/1-timed-poll-solution`)
- [x] Local telemetry export format and agent query workflow: the Grafana stack only, which needs a container runtime (`docker` on `PATH` or `DOCKER_BIN`). Without one, attendees send telemetry to a hosted OTLP backend. See [lectures/3-telemetry.md](./lectures/3-telemetry.md#decisions).
- [x] Specific `@effect/cluster` runtime backing for Exercise 4: `ClusterWorkflowEngine` on `SingleRunner`, over the `WorkshopObject` Durable Object's own SQLite. See [lectures/5-durable-runtime.md](./lectures/5-durable-runtime.md#decisions).
- [ ] Example custom lint rule(s) to highlight alongside Effect LSP tuning in the opening lecture
