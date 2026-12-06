# Lecture 4: From fragile v1 to durable by default

This is the first lecture of Block 2 in the [afternoon session](../../workshops/afternoon/README.md). It runs from 16:15 to 16:30, 15 minutes total, and sets up Exercise 3. All slides for Lecture 4 and Exercise 3 are built in `apps/slides/pages/durable/`, ordered in `apps/slides/slides.md`, and Exercise 3 is built on `exercise/3-workflow` and `exercise/3-workflow-solution` (see [branches.md](../../workshops/afternoon/branches.md)).

**Thesis.** Both failures from Exercise 2 share one cause. The Timed Poll keeps its progress in a fiber's memory, so an eviction wipes out where the run got to and a retry can't tell what already happened. A durable workflow writes each finished step down and replays the rest. Durability used to take too much code to bother with in a prototype. With `effect/workflow`, you write the workflow up front using a `Workflow`, its `Activity` steps, a durable sleep, and an idempotency key. You plug in the storage engine later.

**What participants leave with.** They leave knowing how to split a service into a workflow body and activities, which effects belong in each, why delivery still needs an idempotency key, and how to test the workflow in-process against the in-memory engine.

**How it sets up the next two sessions.** Exercise 3 rewrites the Timed Poll as a workflow on `WorkflowEngine.layerMemory`. That gives the code the right durable structure, though state still lives in memory. Lecture 5 and Exercise 4 swap in a persisted engine without touching the workflow. Slide 9 says this out loud, so nobody expects Exercise 3 to survive `--evict`.

## The story in one pass

1. You saw two failures. They're the same failure. Slides 1 and 2.
2. Making this durable by hand takes a pile of tables, alarms, and keys, which is why prototypes skip it. Slide 3.
3. Effect gives you a Workflow. You declare the contract, and the engine writes each step down and replays it after a restart. Slide 5, then slide 4.
4. You build the body from activities and a durable clock, the pieces the engine records. Slides 6 and 7.
5. A journal can't make the outside world exactly-once. A stable key lets the outside world do that part. Slide 8.
6. The workflow talks to an engine interface, so tests stay fast and production can swap in real storage. Slides 9, 10, and 10b.
7. You check it with the same telemetry loop from Block 1. Slide 11.

Each slide answers the question the last one leaves hanging. Asking why nobody builds this by hand introduces the Workflow, and asking how that survives a restart brings in the journal. From there, activities and the durable clock show what goes in the body. When someone asks whether that fixes duplicates, the honest answer is no, not without a key. Asking how to test and deploy it leads straight to the pluggable engine.

## Running order and time budget

| #   | Slide                                        | Part         | Time | File                                     | Visual                   |
| --- | -------------------------------------------- | ------------ | ---- | ---------------------------------------- | ------------------------ |
| 0   | Durable by default (hero)                    |              | 0:20 | `pages/durable/00-hero.md`               | no                       |
| 1   | Two failures, one cause                      | A: why       | 1:30 | `pages/durable/01-two-failures.md`       | `Dur01v3Timeline`        |
| 2   | Progress lives in memory                     | A            | 1:00 | `pages/durable/02-progress-in-memory.md` | `Dur02v3RestartRun`      |
| 3   | What durability costs by hand                | A            | 1:00 | `pages/durable/03-cost-by-hand.md`       | `Dur03v3Todos`           |
| 5   | The Workflow is the contract                 | B: the idea  | 1:30 | `pages/durable/05-workflow-contract.md`  | `Dur05v2Contracts`       |
| 4   | Write it down, then replay                   | B            | 1:30 | `pages/durable/04-write-it-down.md`      | `Dur04v1Journal`         |
| 6   | Activities are the steps that touch things   | C: the API   | 1:30 | `pages/durable/06-activities.md`         | `Dur06v1BeforeAfter`     |
| 7   | A sleep that outlives the process            | C            | 1:00 | `pages/durable/07-durable-sleep.md`      | `Dur07aStrips`           |
| 8   | Idempotency keys                             | C            | 1:30 | `pages/durable/08-idempotency-keys.md`   | `Dur08v2KeyDerivation`   |
| 9   | The engine is pluggable                      | D: the seams | 1:00 | `pages/durable/09-pluggable-engine.md`   | `Dur09v1EnginePlugboard` |
| 10  | Tests stay in-process                        | D            | 0:45 | `pages/durable/10-tests-in-process.md`   | `Dur10v2Margin`          |
| 10b | Tests stay in-process (test runner)          | D            | 0:30 | `pages/durable/10b-tests-run-fast.md`    | `Dur10v1TestRunner`      |
| 11  | Telemetry for the workflow                   | D            | 1:00 | `pages/durable/11-workflow-telemetry.md` | `Dur11v3AgentLoop`       |
| 12  | Exercise 3 kickoff, instructions, discussion |              | 0:30 | `pages/durable/12-exercise-3.md`         | no                       |

Slide 5 comes before slide 4 so the room sees the Workflow contract before learning how the engine replays it. The numbers stayed as they were because the page and component files already use them.

That comes to about 14 minutes 35 seconds. If you run long, cut in this order: fold slide 2 into slide 1's last click, fold slide 3 into slide 4's notes, and drop slide 10b by mentioning the fast test run on slide 10.

## Slides

### 0. Durable by default (hero)

Section opener in `apps/slides/pages/durable/00-hero.md`, with the subtitle "Work that survives restarts, retries and deploys".

### Part A: why v1 breaks

#### 1. Two failures, one cause

**Message.** The vanished run and the double delivery look unrelated, and they aren't.

- Recap the two failures participants spotted in Exercise 2, pointing back to their own telemetry.
- For the vanished run, `--evict` pushed `workshop_timed_polls_started_total` above `closed + failed`, and the trace had nothing from the Durable Object.
- For the duplicate, `workshop_webhook_received_total` was double `closed`. The receiver stored the results and answered after the timeout, so the retry sent them again.
- Before clicking to the next slide, ask the room what the two have in common.

**Built slide.** `apps/slides/pages/durable/01-two-failures.md` with `Dur01v3Timeline`. Two horizontal timelines walk through activate, wait, close, snapshot, and deliver: the eviction run stops mid-wait, and the duplicate run forks at deliver so two attempts hit the receiver.

#### 2. Progress lives in memory

**Message.** The fiber is the only thing that knows how far the run got, and a fiber doesn't survive its process.

- `PollTimer.run` is a single `Effect.gen`. The running fiber is the only thing that knows whether it is past activate, sleeping, or on attempt 2 of deliver.
- Eviction throws the fiber away, and nothing tells the next isolate a run was in progress.
- The retry has the same blind spot one level down. Attempt 2 can't know that attempt 1 already reached the receiver.
- Name what's missing, which is a record of finished steps kept outside the process.

**Built slide.** `apps/slides/pages/durable/02-progress-in-memory.md` with `Dur02v3RestartRun`. Two instances sit side by side, each showing `PollTimer.ts` with a position marker. Instance 2 restarts from line 77 and steps forward one line per click. Below both, the `polls` table shows the Poll row survives while an empty "steps finished" column shows nothing stored the run's progress.

#### 3. What durability costs by hand

**Message.** This is why prototypes skip durability, and the reason isn't laziness.

- Walk through what a hand-rolled fix takes: a runs table with a status per step, an alarm to wake the object after the wait, resume logic that reads the table and skips finished steps, a key per delivery, and cleanup for finished runs.
- An agent will write every piece of that if you ask, and every piece can be subtly wrong in ways the tests won't catch.
- Most prototypes end up with `Effect.sleep` and a TODO.
- Pivot to the Workflow on slide 5 by asking what happens if the shape of the code gives you all of that.

**Built slide.** `apps/slides/pages/durable/03-cost-by-hand.md` with `Dur03v3Todos`. Shows Exercise 2's v1 `PollTimer.ts` with `// TODO` comments for surviving eviction and avoiding duplicate delivery, each expanding into the tables, alarms, and keys it takes to build by hand.

### Part B: the Workflow, and how it replays

#### 5. The Workflow is the contract

**Message.** You declare a workflow like a service, with a name, a typed payload, success and error schemas, and an idempotency key.

- Start with `Workflow.make("TimedPoll", { payload, success, error, idempotencyKey })`.
- It uses schemas because the engine stores payloads and results. The errors are the same ones from Lecture 2, `PollNotFound` and `ResultsDeliveryFailed`.
- Setting `idempotencyKey: ({ pollId }) => String(pollId)` produces a deterministic execution id. If you start the same Poll twice, the second call attaches to the existing run instead of launching another one.
- `TimedPoll.toLayer(...)` provides the body, and `TimedPoll.execute(payload)` runs it while needing only `WorkflowEngine` in `R`.
- Connect this back to `PollTimerShape` from Lecture 2. It's the same pattern of defining the contract up front and plugging in the implementation later.

**Built slide.** `apps/slides/pages/durable/05-workflow-contract.md` with `Dur05v2Contracts`. Places `PollTimerShape` from Lecture 2 on the left and `Workflow.make` on the right, matching input to payload, success and error types to schemas, and highlighting `idempotencyKey` as the one new line.

#### 4. Write it down, then replay

**Message.** Durable execution runs the same function again from the top and skips any step that already has a recorded result.

- When a step finishes, the engine writes its result to a journal.
- After a crash, the engine runs the workflow function again from the top. Any step with a journal entry returns its recorded value instead of running again.
- Execution picks up at the first step with no entry, so nothing that finished runs twice.
- That creates one ground rule. The function has to make the same decisions on every replay, so anything that reads the clock, randomness, or the network belongs in a recorded step.

**Built slide.** `apps/slides/pages/durable/04-write-it-down.md` with `Dur04v1Journal` under the eyebrow "Inside the engine". Places the five Timed Poll steps beside a journal. Each click advances one step: run 1 writes activate and the wake-up, eviction hits, run 2 reads activate and the wake-up back from the journal, then close, snapshot, and deliver run in sequence, followed by the ground rule.

### Part C: the API

#### 6. Activities are the steps that touch things

**Message.** An `Activity` is the unit the engine records. Anything with a side effect, or anything that reads the world, goes in one, while the workflow body only decides what happens next.

- Wrap each `WorkshopRoom` call and the delivery in `Activity.make({ name: "ActivatePoll", success, error, execute })`.
- That turns the body into a short sequence: activate, sleep, close, snapshot, and deliver.
- The engine only records activities that finish. If a crash cuts an activity off mid-run, replay runs it again, so its side effects have to tolerate a rerun. Closing a Poll that's already closed must be a no-op, for example.
- This rule maps straight to a lint rule banning `Clock`, `Random`, and `HttpClient` in a workflow body outside an activity, which ties back to Lecture 1.

**Built slide.** `apps/slides/pages/durable/06-activities.md` with `Dur06v1BeforeAfter`. Shows Exercise 1's `PollTimer.run` beside `TimedPoll.toLayer`, moving side-effecting calls into `Activity.make` boxes while leaving control flow outside. The amber `ClosePoll` box carries the "may run twice" chip, and the speaker notes include a room sorting question on what belongs inside an activity.

#### 7. A sleep that outlives the process

**Message.** The wait becomes a scheduled wake-up stored with the run, not a sleeping fiber.

- Replace `Effect.sleep` with `DurableClock.sleep({ name: "TimeLimit", duration })`.
- Watch out for the default threshold. Any sleep at or under 60 seconds stays in memory because of `DurableClock.InMemoryThreshold`. The exercise uses 10-second timers, so it needs `inMemoryThreshold: 0` to get a durable clock. A persisted engine such as the Cloudflare one sets that threshold to zero for you.
- The durable clock is a stored row with its wake-up time. On Cloudflare, a Durable Object alarm wakes the object to read it, which is the alarm you'd have built by hand on slide 3. Lecture 5 wires it up for the cluster engine.

**Built slide.** `apps/slides/pages/durable/07-durable-sleep.md` with `Dur07aStrips`. Stacks a process strip above a storage shelf on one time axis for both v1 and the workflow. Eviction cuts only the process strips, leaving the workflow's `TimeLimit` token on its shelf until the alarm fires at 10 s and starts a new process. The final click highlights `inMemoryThreshold: 0` in `DurableClock.sleep`.

#### 8. Idempotency keys

**Message.** The journal stops a finished step from running twice, but it can't stop an unfinished one from reaching the world twice. The receiver dedupes, and the workflow gives it a stable key to do that with.

- Walk back through the duplicate failure. Attempt 1 reached the receiver and timed out on the way back, so the activity never finished and its retry sent again. A workflow alone doesn't change that.
- `Activity.idempotencyKey("DeliverResults")` hashes the execution id and the step name. It produces the same value for every attempt and every replay of this run.
- Send it in an `Idempotency-Key` header. The receiver stores a delivery once per key and answers the same way to a repeat.
- Exactly-once delivery takes two sides: a stable key on the sender and dedup on the receiver. Slack and Discord webhooks don't dedupe, so for those, at-least-once is the honest guarantee.

**Built slide.** `apps/slides/pages/durable/08-idempotency-keys.md` with `Dur08v2KeyDerivation`. Traces key derivation from the payload: per run, `Workflow.make` hashes `"9:TimedPoll:42"` into the `executionId`, and per step, `Activity.idempotencyKey("DeliverResults")` hashes `"<executionId>-DeliverResults"` into the `Idempotency-Key` header sent on every attempt.

### Part D: the seams

#### 9. The engine is pluggable

**Message.** `WorkflowEngine` is a service like any other, so the workflow doesn't know where its journal lives.

- The workflow needs `WorkflowEngine` in `R`, and nothing else about storage.
- `WorkflowEngine.layerMemory` keeps the journal in memory. It's fast and fine for tests, though it won't survive eviction.
- A persisted engine like Effect Cluster or the Cloudflare Durable Object engine keeps the same interface and puts the journal in storage. That's Lecture 5.
- `PollTimer.run` keeps its signature and now calls `TimedPoll.execute`, so nothing that calls `PollTimer` changes.
- Be upfront with the room about Exercise 3. The code gets the durable workflow shape, and `--evict` still loses the run. Exercise 4 makes it durable for real.

**Built slide.** `apps/slides/pages/durable/09-pluggable-engine.md` with `Dur09v1EnginePlugboard`. Brings back Lecture 2's plugboard with a `WorkflowEngine` socket: `layerMemory` is plugged in, and a dashed cable for the persisted engine waits beside its socket for Lecture 5.

#### 10. Tests stay in-process

**Message.** The sub-second loop from Exercise 1 survives the rewrite.

- Wiring `TimedPoll.layer` and `WorkflowEngine.layerMemory` into `TestLayer` and `TestApp` lets all Exercise 1 and 2 `PollTimer` tests run against the workflow with their logic unchanged.
- With `inMemoryThreshold: 0`, the run suspends on `DurableClock.sleep`, and `Workflow.make` hashes the execution id with WebCrypto outside `TestClock`'s control. Each test that moves the clock waits for `Suspended` via the `suspended(...)` helper before calling `TestClock.adjust`, and `TestWebCrypto` handles the SHA-256 hash inside `DeliverResults`.

**Built slide.** `apps/slides/pages/durable/10-tests-in-process.md` with `Dur10v2Margin`. Uses a magic-move diff on `PollTimer.test.ts` showing the three changed lines: `yield* suspended(...)` before `TestClock.adjust`, plus `TimedPoll.layer` and `WorkflowEngine.layerMemory` in `TestLayer`.

#### 10b. Tests stay in-process (test runner)

**Message.** The full suite, including the two new workflow tests, still passes in under a second.

- The workflow makes two new tests in `apps/workshop/test/TimedPoll.test.ts` possible: starting the same Poll twice gives one execution, and every delivery attempt carries the same `Idempotency-Key`.
- `TestClock.adjust` drives `DurableClock.sleep` with no real waiting once the forked run suspends.

**Built slide.** `apps/slides/pages/durable/10b-tests-run-fast.md` with `Dur10v1TestRunner`. Shows a Vitest terminal running the six Exercise 1 `PollTimer` tests and the two new `TimedPoll` tests in under a second.

#### 11. Telemetry for the workflow

**Message.** Every activity gets a span, so you verify the workflow with the same agent loop from Block 1.

- The engine emits `TimedPoll.execute` with the `executionId` attribute, one span per activity name, and `WorkflowEngine.scheduleClock` for the durable sleep.
- The resumed run lands in the same trace under `WorkflowEngine.deferredDone`, replaying completed activities like `ActivatePoll` in 0 ms with no SQL underneath.
- The Exercise 2 metrics still apply. Checking `received = closed` confirms dedup worked, and `started = closed + failed` checks survival on a persisted engine in Exercise 4.
- Close with the takeaway that guardrails, tests, and telemetry are what made durability cheap enough to do in the prototype.

**Built slide.** `apps/slides/pages/durable/11-workflow-telemetry.md` with `Dur11v3AgentLoop` and `Dur11Traces`. Reuses Lecture 3's metric, trace, and log structure on larger planes, showing before-and-after traces for Poll 42 with its real `executionId` and `idempotencyKey` from the spike, ending on the receiver's one store and one skip log lines.

### 12. Exercise 3: kickoff, instructions, and discussion

Uses the same layout as Exercises 1 and 2: a kickoff hero, an instructions slide pointing at [docs/workshops/afternoon/exercises/3-workflow.md](../../workshops/afternoon/exercises/3-workflow.md), and a discussion slide with four cards (the split, the key, the trace, the eviction). Built in `apps/slides/pages/durable/12-exercise-3.md`, backed by `exercise/3-workflow` and `exercise/3-workflow-solution` in [branches.md](../../workshops/afternoon/branches.md).

## Decisions

- **Engine for Exercise 3.** Exercise 3 runs on `WorkflowEngine.layerMemory`, giving the code the durable workflow shape while `--evict` still loses the run, and Exercise 4 swaps in a persisted engine. We passed on `CloudflareWorkflowEngine` from `@effect/platform-cloudflare` (experimental since 4.1.3), because surviving `--evict` in Exercise 3 would have undercut Lecture 5.
- **`TestClock` with a durable clock.** Confirmed in a spike on `effect` 4.2.0: `TestClock.adjust` drives `DurableClock.sleep` with `inMemoryThreshold: 0` on `layerMemory` with no real waiting, as long as the forked workflow reaches the sleep first. Tests wait for that with `suspended(...)`, polling `TimedPoll.poll` until `Suspended` just as Effect's own workflow tests do, and `TestWebCrypto` covers the SHA-256 hash inside `DeliverResults`. Adjusting straight after `Effect.forkChild` moves the clock too early and hangs the run.
- **Replay trace shape.** The same spike confirmed that a resumed run stays in one trace. `PollTimer.run` stays at the root with `TimedPoll.execute` under it, and `executionId` appears on `TimedPoll.execute` and on every activity span. After `WorkflowEngine.scheduleClock`, the resumed run nests under `WorkflowEngine.deferredDone` and replays completed activities in 0 ms. Each `Activity.retry` attempt creates its own `DeliverResults` span and `ResultsSink.deliver` child, separated by `Activity.retry/DeliverResults/<n>` and a sleep span. The engine does not add an attempt or key attribute automatically, so `DeliverResults` annotates its span with `idempotencyKey`. Under the default 60 s threshold, the sleep runs as an in-memory `DurableClock/TimeLimit` activity with no suspend or replay. Each later durable wait nests the resumed run one level deeper. Replaying the `TimeLimit` sleep once scheduled a second `TimeLimit` clock, which was harmless here, though we haven't confirmed why.
- **Receiver deduplication.** The Exercise 3 starter's `DevWebhook` skips a repeated `Idempotency-Key`, so participants focus on workflow code rather than receiver code.
- **`closePoll` on a closed Poll.** `WorkshopRoom.closePoll` returns early when a Poll is not active, so a rerun after a mid-activity crash is a safe no-op.
