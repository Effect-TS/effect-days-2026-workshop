# Effect Days 2026 workshop: afternoon session

![Agent-Ready Effect: the afternoon workshop](../../assets/afternoon-banner.svg)

This is the session plan for presenters and contributors working on "Agent-Ready Effect", the afternoon workshop.

Max hosts the session from 14:15 to 17:30, with 2h 45m of active time across two blocks and a 30m break. The afternoon focuses on setting up an Effect environment with guardrails so coding agents build production-grade systems by default. It picks up from John De Goes's morning session on architectural thinking and software quality principles in Effect and turns those ideas into automated backpressure and feedback loops around one multi-step service for the whole afternoon.

## Files in this folder

- [branches.md](./branches.md): Demo and exercise branches, their bases, and expected check results.
- [lsp-demo.md](./lsp-demo.md): Follow-along handout for the live demo at the end of Lecture 1.
- [exercises/1-timed-poll.md](./exercises/1-timed-poll.md): Participant handout for Exercise 1.
- [exercises/2-telemetry.md](./exercises/2-telemetry.md): Participant handout for Exercise 2.
- [exercises/3-workflow.md](./exercises/3-workflow.md): Participant handout for Exercise 3.
- [exercises/4-cluster.md](./exercises/4-cluster.md): Participant handout for Exercise 4.

The planning notes behind the session live in [docs/internal/](../../internal/README.md). They aren't needed to run or attend it.

- [timed-poll.md](../../internal/timed-poll.md): The original specification for the Timed Poll service built across Exercises 1 to 4.
- [lectures/3-telemetry.md](../../internal/lectures/3-telemetry.md): Slide outline and spike results for Lecture 3.
- [lectures/4-durable-workflows.md](../../internal/lectures/4-durable-workflows.md): Slide outline and settled questions for Lecture 4.
- [lectures/5-durable-runtime.md](../../internal/lectures/5-durable-runtime.md): Slide outline, the engine decision, and the Exercise 4 timing run for Lecture 5.

## Learning objectives

By the end of the afternoon session, participants will be able to:

1. **Configure (Apply).** Pair fast static backpressure with focused, high-signal context to keep coding agents on track.
2. **Design (Create).** Structure Effect services around clean interfaces rather than implementations.
3. **Instrument and diagnose (Apply / Analyze).** Export local Effect spans, logs, and metrics so an agent can diagnose runtime defects that types and unit tests miss.
4. **Build and deploy (Create / Apply).** Convert a multi-step service into a durable `effect/workflow`, swap its in-memory engine for an `effect/cluster` runtime layer, and verify execution through tests and activity traces.

---

## Block 1 (14:15 to 15:45, 90m): Building an agent-ready Effect environment

### 14:15 to 14:30 (15m) Lecture: Automated backpressure beats markdown rules

The lecture walks through three problems developers hit with coding agents in bespoke Effect codebases, along with how to solve each one:

1. **Convention drift and escape hatches.** Every codebase has its own conventions, and agents drift from prose rules in `AGENTS.md` or `CLAUDE.md`. When Effect's types push back, agents reach for escape hatches like `as any` or `Effect.orDie`, or turn the check off. Hard static backpressure fixes this. Tune the Effect Language Service diagnostics with strict rules on and unwanted ones like unstable API off, and add custom lint rules that encode team preferences and ban escape hatches. That leaves suppression as the only remaining escape hatch, so require every disabled check to state its reason and have a human review any new one.
2. **Non-idiomatic code and stale API usage.** Agents guess at Effect APIs from training data and web snippets, while dumping everything into a prompt bloats context. Effect and a few other libraries ship TypeScript source and agent guides like `AGENTS.md` or AI docs in the npm package, but most don't, and agents often skip gitignored `node_modules`. Give the agent the real source instead, regardless of how each package is published. Vendor Effect and other key dependencies into `.repos/` with `git subtree`, pinned to the installed version, and point `AGENTS.md` at it as read-only reference material starting with `.repos/effect/LLMS.md`. Keep the repo's own guidance short and routed. `AGENTS.md` names which pattern guide or example file to read for each area, so canonical patterns enter context only when needed.
3. **Slow, low-signal iteration loops.** Waiting on slow checks or relying on markdown rules in context wastes turns. Wire formatting, linting, and typechecking with LSP diagnostics into one fast CLI check, `pnpm check`, so the agent gets immediate feedback with far higher signal than prose instructions. Write each failure to name the fix. That error message becomes the most precisely timed context the agent gets.

Close with the layered model: types and LSP first, then lint, then fast tests, and finally review, where an AI reviewer checks changed lines against the same guides the agent reads, followed by a human. Anything a machine can check moves down into types or lint. Save prose for judgment calls.

At the end of Lecture 1, spend about 5m on a live demo. Start with a tour of the repo showing each piece from the lecture: `AGENTS.md` routing, `.repos/`, the Effect Language Service config, the oxlint preset, `pnpm check`, and CI. Then switch to the `demo/lsp-bugs` branch, which plants five bugs in the existing `PresenterTokens` service that plain TypeScript accepts. Show `pnpm typecheck` passing and `pnpm lint` failing on each bug, toggle the Effect rules off and on in both oxlint and the type check, and show the diagnostics CLI's `pretty`, `json`, and `github-actions` output. The step-by-step script is in the speaker notes of the "Live demo" slide, the last slide before Lecture 2, and participants can follow along with [lsp-demo.md](./lsp-demo.md).

### 14:30 to 14:45 (15m) Lecture: Architecting a service for good patterns and fast tests

- Design a concrete multi-step service for the workshop app with a clean interface boundary, typed errors, and swappable `Layer`s and `SqlClient`, so both humans and agents can test it in-process without mocks.
- The service is the [Timed Poll](../../internal/timed-poll.md). The lecture introduces its interface, its errors, and its `ResultsSink` dependency, so Exercise 1 can start straight away.
- Open with two sequence diagrams: today's flow, where a Facilitator has to come back and close a Poll by hand, and the Timed Poll that takes over that job.
- The thesis is that a service's type is its contract, and every dependency in it is a seam you can swap. The lecture covers three concepts that Exercise 1 needs:
  1. **The contract.** Define `PollTimerShape` and `ResultsSink` as `Context.Service`s with nothing in `R`. Cover their tagged errors in the speaker notes rather than on a slide of their own. A second slide calls `PollTimer` from a Facilitator endpoint before anything implements it. `R` records the requirement, and the compiler only asks for a layer where the effect runs.
  2. **Requirements live in the layer.** Walk through a small generic `Signup` example rather than app code. Dependencies move out of the method's `R` into the layer constructor, and the layer's type carries them instead.
  3. **Swap the seams.** Present the `TestApp` harness, with a real middle and fake edges, as a plugboard where production edges unplug and test edges plug into the same sockets. Show `TestClock` as a fast-forward scrubber over the Presenter Token's 24-hour lifetime rather than code, since time is a seam too.
- The slides show the Timed Poll's interface and errors from the starter branch, never its implementation or tests, because those are the exercise. Implementation and test patterns come from code already in the app.

### 14:45 to 15:05 (20m) Exercise 1: Build and test the service

- Wire the service and write fast in-process tests with `TestApp` and `TestClock` to give the agent a sub-second feedback loop.
- Participants build the [Timed Poll](../../internal/timed-poll.md#exercise-1-build-and-test-the-service-20m) on `exercise/1-timed-poll`. The branch fails typecheck until they implement `PollTimer.layer`; then they add a logging `ResultsSink` and fill in five `it.todo` tests.
- The deck includes a kickoff title slide, an instructions slide with the commands, files, and what "done" looks like for each step, and a discussion slide for the last 5 minutes. That closing slide covers four prompts on the contract, the seams, time, and the bonus, plus a teaser for Exercise 2.
- Participant handout: [exercises/1-timed-poll.md](./exercises/1-timed-poll.md).

### 15:05 to 15:20 (15m) Lecture: Closing the runtime gap

- Cover where static checks and unit tests stop.
- Instrument Effect services with spans, domain attributes, structured logs, and metrics so both humans reading a dashboard and coding agents can use the telemetry. Make it queryable locally while developing, and in production when that's where the bug is.
- Slide-by-slide outline, visuals, and the handoff into Exercise 2: [lectures/3-telemetry.md](../../internal/lectures/3-telemetry.md).

### 15:20 to 15:40 (20m) Exercise 2: Runtime telemetry in the agent loop

- Instrument the service and have the agent use local telemetry to diagnose a runtime bug.
- The trace also reveals a durability flaw in the naive multi-step v1 service, such as partial failure or duplicate side effects on retry.
- Participant handout: [exercises/2-telemetry.md](./exercises/2-telemetry.md).

### 15:40 to 15:45 (5m) Cliffhanger into break

- Point at that trace to set up Block 2. Teams usually punt durability in a prototype because it is verbose, but with these guardrails in place you can fix it properly up front.

---

## Break (15:45 to 16:15, 30m)

---

## Block 2 (16:15 to 17:30, 75m): Prototyping properly with durability by default

### 16:15 to 16:30 (15m) Lecture: From fragile v1 to durable by default (`effect/workflow`)

- Pick up right from the Block 1 trace.
- Model the multi-step service with `Workflow` and `Activity` against the abstract `WorkflowEngine` interface, starting with fast in-process tests. Automatic activity spans flow straight into Block 1's local telemetry.
- Slide-by-slide outline and built visuals: [lectures/4-durable-workflows.md](../../internal/lectures/4-durable-workflows.md).

### 16:30 to 16:50 (20m) Exercise 3: Migrate the service to a durable Workflow

- Have the agent refactor the Block 1 service into a typed `Workflow` with `Activity` steps, using static checks, the in-process test suite, and local telemetry to keep it on track.
- Participant handout: [exercises/3-workflow.md](./exercises/3-workflow.md).

### 16:50 to 17:00 (10m) Lecture: Wiring the durable runtime layer (`effect/cluster`)

- Explain why Workflows need a durable runtime layer in production.
- Show how coding to interfaces lets us swap the in-memory `WorkflowEngine` for Effect Cluster, backed by persisted storage on Cloudflare, without changing workflow business logic.
- Slide-by-slide outline and the handoff into Exercise 4: [lectures/5-durable-runtime.md](../../internal/lectures/5-durable-runtime.md).

### 17:00 to 17:20 (20m) Exercise 4: Back the Workflow with Effect Cluster

- Wire the Cluster runtime layer into the workshop app with the agent, run the workflow end-to-end against real persisted storage, and check execution in local activity traces.
- Participant handout: [exercises/4-cluster.md](./exercises/4-cluster.md). The starter and solution branches are `exercise/4-cluster` and `exercise/4-cluster-solution`, documented in [branches.md](./branches.md).

### 17:20 to 17:30 (10m) Closing and Q&A

- Wrap up with a Monday-morning checklist that ties John's morning architecture principles to the afternoon's agent environment. Hard stop at 17:30.
