# Lecture 4: From fragile v1 to durable by default

The first lecture of Block 2 in the [afternoon session](../README.md) (16:15 to 16:30, 15m), and the setup for Exercise 3. Status: built. The slides are `apps/slides/pages/durable/`, and each slide section below ends with what was chosen.

**Thesis:** both failures from Exercise 2 have one cause. The Timed Poll keeps its progress in a fiber's memory, so an eviction forgets where it was and a retry can't tell what already happened. A durable workflow writes each finished step down and replays the rest. Durability used to cost too much code to bother with in a prototype. With `effect/workflow` it is a shape you write now (a `Workflow`, its `Activity` steps, a durable sleep, an idempotency key) and an engine you plug in later.

**What participants leave with:** how to split a service into a workflow body and activities, which effects belong in which, why the delivery still needs an idempotency key, and how to test the workflow in-process against the in-memory engine.

**How it lands on the next two sessions:** Exercise 3 rewrites the Timed Poll as a workflow on `WorkflowEngine.layerMemory`, which has the right shape but still lives in memory. Lecture 5 and Exercise 4 swap the engine for a persisted one without touching the workflow. Slide 9 says this out loud, so nobody expects Exercise 3 to survive `--evict`.

## The story in one pass

1. You saw two failures. They're the same failure. (slides 1 and 2)
2. Making it durable by hand is a pile of tables, alarms and keys, which is why prototypes skip it. (slide 3)
3. Effect gives you a Workflow: you declare the contract, and the engine writes each step down and replays it after a restart. (slides 5, then 4)
4. The body is built from pieces the engine records: activities and a durable clock. (slides 6 and 7)
5. A journal doesn't make the outside world exactly-once. A stable key lets the world do that part. (slide 8)
6. The workflow codes to an engine interface, so tests stay fast and production can swap in storage. (slides 9 and 10)
7. You check it with the same telemetry loop as Block 1. (slide 11)

Each slide answers the question the previous one raises. "Why does nobody do this?" leads to the Workflow. "How does that survive a restart?" leads to the journal. "What goes in the body?" leads to activities and the clock. "Does it fix the duplicate?" gets the honest answer: only with a key. "How do I test it, and where does it run?" leads to the engine.

## Running order and time budget

| #  | Slide                                      | Part         | Time | Visual |
| -- | ------------------------------------------ | ------------ | ---- | ------ |
| 0  | Durable by default (hero)                  |              | 0:20 | no     |
| 1  | Two failures, one cause                    | A: why       | 1:30 | yes    |
| 2  | Progress lives in memory                   | A            | 1:00 | yes    |
| 3  | What durability costs by hand              | A            | 1:00 | yes    |
| 5  | The Workflow is the contract               | B: the idea  | 1:30 | yes    |
| 4  | Write it down, then replay                 | B            | 1:30 | yes    |
| 6  | Activities are the steps that touch things | C: the API   | 1:30 | yes    |
| 7  | A sleep that outlives the process          | C            | 1:00 | yes    |
| 8  | Idempotency keys                           | C            | 1:30 | yes    |
| 9  | The engine is pluggable                    | D: the seams | 1:00 | yes    |
| 10 | Tests stay in-process                      | D            | 1:00 | yes    |
| 11 | Telemetry for the workflow                 | D            | 1:00 | yes    |
| 12 | Exercise 3 kickoff and instructions        |              | 0:30 | no     |

Slide 5 runs before slide 4: the Workflow comes first, then how the engine replays it. The numbers stay as they were because the page and component files use them.

That's about 14 minutes. If it runs long, cut in this order: fold slide 2 into slide 1's last click, fold slide 3 into slide 4's notes, fold slide 10 into slide 9.

## Slides

### 0. Durable by default (hero)

Hero, same style as the other section openers. Subtitle: "Make the Timed Poll survive what Exercise 2 did to it."

### Part A: why v1 breaks

#### 1. Two failures, one cause

**Message:** the vanished run and the double delivery look unrelated, and they aren't.

- Recap the two things participants found in Exercise 2, using their own telemetry.
- The vanished run: after `--evict`, `started` went above `closed + failed`, and the trace had nothing from the Durable Object.
- The duplicate: `workshop_webhook_received_total` was double `closed`. The receiver stored the results, then answered after the timeout, so the retry sent them again.
- Ask the room what the two have in common before clicking to the next slide.

**Visual options:**

1. **The two exhibits.** Slide 7's ghost run on the left and the duplicate delivery trace on the right, both at reduced size, with their metric strips. On click, a single label drops between them: "progress lived in memory".
2. **Counter board.** Four big counters (started, closed, failed, received) animating to the values from a real Exercise 2 run. Two mismatches light up in turn: `started ≠ closed + failed`, then `received = 2 × closed`.
3. **Timeline of one Poll.** One horizontal timeline per failure: activate, wait, close, snapshot, deliver. The eviction run stops in the middle of the wait. The duplicate run reaches deliver, and the delivery forks into two arrows reaching the receiver.

**Recommended:** 1. It reuses visuals the room has already seen, so the slide costs no explanation.

**Chosen:** 3, built as `pages/durable/01-two-failures.md` with `Dur01v3Timeline`.

#### 2. Progress lives in memory

**Message:** the fiber is the only thing that knows how far the run got, and a fiber doesn't survive its process.

- `PollTimer.run` is one `Effect.gen`. Where it is in that function (past activate, sleeping, on attempt 2 of deliver) exists only in the running fiber.
- Eviction throws the fiber away, and nothing tells the next isolate there was a run.
- The retry has the same blind spot one level down. Attempt 2 can't know that attempt 1 reached the receiver.
- Name the missing thing: a record of which steps finished, kept outside the process.

**Visual options:**

1. **The program counter.** `PollTimer.run`'s source with a highlighted "you are here" marker moving down the lines. On eviction, the code stays and the marker vanishes. The caption says the code is still there and the position is gone.
2. **Fiber in a box.** The Durable Object drawn as a box holding the fiber, its stack and a small "step 2 of 5" badge. `state.abort()` empties the box. A second box appears for the next request with the same code and no badge.
3. **Two memories.** Two columns, "in the isolate" (fiber stack, sleep timer, retry counter) and "in storage" (Poll row, votes). Everything the run needs to resume is in the left column.

**Recommended:** 1. The marker vanishing is the clearest picture of "position is state".

**Chosen:** a combination of 1 and 2, built as `pages/durable/02-progress-in-memory.md` with `Dur02v3RestartRun`. Two instances side by side, each with `PollTimer.ts` and a marker. Instance 2 is started again and runs from line 77, one click per line. The `polls` table under both shows the Poll row survives, and on the last click an empty "steps finished" column shows the run's progress was never stored.

#### 3. What durability costs by hand

**Message:** this is why prototypes skip it, and the reason isn't laziness.

- List what a hand-rolled fix needs: a runs table with a status per step, an alarm to wake the object after the wait, resume logic that reads the table and skips finished steps, a key per delivery, cleanup for runs that finished.
- Every item is code an agent will write if asked, and every item can be subtly wrong in a way the tests don't show.
- The usual result is a prototype with `Effect.sleep` and a TODO.
- Turn the slide: what if the shape of the code gave you all of that?

**Visual options:**

1. **The checklist.** The list above as cards. Each card shows the rough line count of a hand-written version, and they add up to a total in the corner. The last click collapses all the cards into one line: `Workflow.make(...)`.
2. **Diff size.** Two diff stats side by side: "make it durable by hand" (a big red and green bar across several files) and "make it a workflow" (a small one). The numbers come from a real spike.
3. **The TODO.** The v1 code with `// TODO: survive eviction` and `// TODO: don't deliver twice` in it. Each TODO expands into the tables, alarms and keys it stands for.

**Recommended:** 2 if the spike gives real numbers. They have to be measured, not guessed. Otherwise 1.

**Chosen:** 3, built as `pages/durable/03-cost-by-hand.md` with `Dur03v3Todos`. Its notes hand off to the Workflow on slide 5.

### Part B: the Workflow, and how it replays

#### 5. The Workflow is the contract

**Message:** a workflow is declared like a service: a name, a typed payload, success and error schemas, and an idempotency key.

- `Workflow.make("TimedPoll", { payload, success, error, idempotencyKey })`.
- Schemas because the engine stores payloads and results. The errors are the ones from Lecture 2: `PollNotFound`, `ResultsDeliveryFailed`.
- `idempotencyKey: ({ pollId }) => pollId` gives a deterministic execution id. Starting the same Poll twice attaches to the existing run instead of starting a second one.
- `TimedPoll.toLayer(...)` provides the body. `TimedPoll.execute(payload)` runs it and needs only `WorkflowEngine` in `R`.
- Tie back to Lecture 2: same idea as `PollTimerShape`, a type that's the contract and leaves the implementation for later.

**Visual options:**

1. **Annotated declaration.** The `Workflow.make` call, with each option explained by a callout on click: payload goes to storage, errors are typed, key gives the execution id.
2. **Contract next to contract.** `PollTimerShape` from Lecture 2 on the left, `Workflow.make` on the right, with lines matching input to payload, the success type to the success schema, and each error to its schema. One new line, the key, has no partner.
3. **Two calls, one run.** Code on top. Below, two `execute` calls with the same `pollId` arrive at the engine and merge into one execution id, while a call with a different `pollId` starts a second run.

**Recommended:** 2, then 3's merge as a final click. 2 uses what the room already knows, and 3 shows what the key does.

**Chosen:** 2 on its own, built as `pages/durable/05-workflow-contract.md` with `Dur05v2Contracts`.

#### 4. Write it down, then replay

**Message:** durable execution means running the same function again and skipping the steps that already have a recorded result.

- Each step's result is written to a journal when it finishes.
- After a crash, the engine runs the workflow function again from the top. A step that has a journal entry returns the recorded value instead of running.
- Execution resumes at the first step with no entry, so nothing that finished runs twice.
- Ground rule this creates: the function has to make the same decisions on every replay. Anything that reads the clock, randomness or the network has to be a recorded step.

**Visual options:**

1. **Journal beside the code.** The five Timed Poll steps on the left, an empty journal on the right. Each step fills a journal row as it runs. Crash during the wait. Replay: step 1 runs again in grey and returns instantly from its row, the wait picks up, steps 3 to 5 fill their rows.
2. **Tape replay.** A strip of film frames, one per step. The crash cuts the strip. On replay, the playhead fast-forwards over the recorded frames and slows to normal speed at the first blank one.
3. **Event-sourcing table.** A plain table, `step | result | at`. Rows appear one per click, the crash greys the screen, and the replay highlights each existing row as "read, not run".

**Recommended:** 1. It sets up the code slides, because each journal row becomes an `Activity` on slide 6.

**Chosen:** 1, built as `pages/durable/04-write-it-down.md` with `Dur04v1Journal`, eyebrow "Inside the engine". One click per replay step: run 1 writes activate, then the wake-up; eviction; run 2 reads activate, then the wake-up; close, snapshot and deliver run in sequence on one click; then the ground rule.

### Part C: the API

#### 6. Activities are the steps that touch things

**Message:** an `Activity` is the unit the engine records. Anything with a side effect, or that reads the world, goes in one. The workflow body only decides what happens next.

- `Activity.make({ name: "ActivatePoll", success, error, execute })` around each `WorkshopRoom` call and the delivery.
- The body becomes a short list: activate, sleep, close, snapshot, deliver.
- Only completed activities are recorded. If an activity is cut off mid-run, it runs again on replay, so its side effects have to tolerate that. Closing a Poll that's already closed must be a no-op, for example.
- The rule fits a lint rule: no `Clock`, `Random` or `HttpClient` in a workflow body outside an activity. This links back to Lecture 1.

**Visual options:**

1. **Before and after.** `PollTimer.run` from Exercise 1 on the left, the workflow body on the right. On click, each side-effecting line on the left is wrapped in an activity box on the right, and the plain control flow stays outside the boxes.
2. **Inside or outside.** A sorting slide. Cards for `WorkshopRoom.closePoll`, `Clock.currentTimeMillis`, `if (results.total === 0)`, `HttpClient.post` and `Random.next` drop into "activity" or "workflow body", one per click.
3. **Journal rows again.** Slide 4's journal, with each row now labelled with its `Activity.make` name. The code appears beside it.

**Recommended:** 1 for the main slide. Move 2's sort into the speaker notes as a question to the room.

**Chosen:** 1, built as `pages/durable/06-activities.md` with `Dur06v1BeforeAfter`. No note box at the bottom: the ClosePoll rerun point is the amber box, its "may run twice" chip and the notes. Code at 14px, activity boxes with a thin, faint border.

#### 7. A sleep that outlives the process

**Message:** the wait becomes a scheduled wake-up stored with the run, not a sleeping fiber.

- `DurableClock.sleep({ name: "TimeLimit", duration })` replaces `Effect.sleep`.
- Gotcha: by default, a sleep at or under 60 seconds stays in memory (`DurableClock.InMemoryThreshold`). The exercise uses 10-second timers, so it needs `inMemoryThreshold: 0` to get a durable clock. A persisted engine such as the Cloudflare one sets the threshold to zero for you.
- The durable clock is a stored row with its wake-up time. On Cloudflare, an alarm on the Durable Object is what wakes the object to read it, which is the alarm you'd have built by hand on slide 3. Lecture 5 wires it up for the cluster engine.

**Visual options:**

1. **Alarm clock vs. sleeping fiber.** Top lane: a fiber sleeping, with an eviction that erases it. Bottom lane: a clock row written to storage, the eviction, then an alarm that wakes a new isolate that carries on.
2. **The threshold dial.** A ruler from 0s to 120s with the 60-second mark. A 10-second sleep lands left of the mark, labelled "in memory". Moving the threshold to 0 flips it to "durable".
3. **Code swap.** `Effect.sleep(duration)` in v1 becomes `DurableClock.sleep({ name, duration, inMemoryThreshold: 0 })`, with the threshold option highlighted as "the line you'll forget".

**Recommended:** 1, with 3's highlighted option as the last click. The threshold is the trap participants will hit in Exercise 3.

**Chosen:** a redesign of 1, built as `pages/durable/07-durable-sleep.md` with `Dur07aStrips`. Each lane (v1, workflow) is a process strip above a storage shelf on one time axis. The eviction cuts only the process strips. The workflow's `TimeLimit` token sits on its shelf and fires the alarm at 10 s, which starts a new process. The last click shows the `DurableClock.sleep` line with `inMemoryThreshold: 0` highlighted.

#### 8. Idempotency keys

**Message:** the journal stops a finished step from running twice. It can't stop an unfinished one from reaching the world twice. The receiver dedupes, and the workflow gives it a stable key to do that with.

- Replay the duplicate: attempt 1 reached the receiver and timed out on the way back, so the activity never finished and its retry sent again. A workflow alone doesn't change that.
- `Activity.idempotencyKey("Deliver")` hashes the execution id and the name. The value is the same for every attempt and every replay of this run.
- Send it as an `Idempotency-Key` header. The receiver stores a delivery once per key and answers the same way to a repeat.
- Exactly-once delivery takes two sides: a stable key on the sender and dedup on the receiver. Slack and Discord webhooks don't dedupe, so for those, at-least-once is the honest guarantee.

**Visual options:**

1. **The duplicate, fixed.** Slide 5 of Lecture 3's network lanes, sender to receiver. Attempt 1 arrives and stores, then its response is lost. Attempt 2 arrives with the same key and the receiver answers "already have it". The stored count stays at one.
2. **Key derivation.** A small pipeline: execution id + "Deliver" → hash → header. Under it, attempts 1 and 2 and a replay after eviction all produce the same key.
3. **Guarantee matrix.** A 2×2 table: sender key yes/no against receiver dedup yes/no, with "at-least-once" in three cells and "effectively once" in one.

**Recommended:** 1. It replays the failure the room diagnosed, now with the fix, and the stored count is the punchline.

**Chosen:** 2, retitled "Idempotency keys", built as `pages/durable/08-idempotency-keys.md` with `Dur08v2KeyDerivation`. The derivation is traced from the payload: per run, `Workflow.make` hashes `"9:TimedPoll:42"` into the executionId; per step, `Activity.idempotencyKey("DeliverResults")` hashes `"<executionId>-DeliverResults"` into the key.

### Part D: the seams

#### 9. The engine is pluggable

**Message:** `WorkflowEngine` is a service like any other, so the workflow doesn't know where its journal lives.

- The workflow needs `WorkflowEngine` in `R`, and nothing else about storage.
- `WorkflowEngine.layerMemory` keeps the journal in memory. It's fast and fine for tests, and it doesn't survive eviction.
- A persisted engine (Effect Cluster, or the Cloudflare Durable Object engine) keeps the same interface and puts the journal in storage. That's Lecture 5.
- `PollTimer.run` keeps its signature and now calls `TimedPoll.execute`. Nothing that calls `PollTimer` changes.
- Say plainly: after Exercise 3 the shape is durable, and `--evict` still loses the run. Exercise 4 makes it durable for real.

**Visual options:**

1. **The plugboard again.** Lecture 2's plugboard, with a new `WorkflowEngine` socket. `layerMemory` is plugged in now, and a Cluster plug waits beside it, labelled "Lecture 5".
2. **Layer stack.** `PollTimer` → `TimedPoll` workflow → `WorkflowEngine` → storage, as stacked bars. The bottom bar swaps between "memory" and "SQLite / Durable Object" without the bars above moving.
3. **Same code, two runs.** One workflow file in the middle, with an arrow to a test run (memory, under a second) and an arrow to a deployed run (persisted, survives eviction).

**Recommended:** 1. Reusing the plugboard makes the point that this is the seam pattern from Lecture 2, not a new idea.

**Chosen:** 1, retitled "The engine is pluggable", built as `pages/durable/09-pluggable-engine.md` with `Dur09v1EnginePlugboard`. The persisted engine's cable is dashed and runs into its socket.

#### 10. Tests stay in-process

**Message:** the sub-second loop from Exercise 1 survives the rewrite.

- `TestApp` plus `WorkflowEngine.layerMemory`: the five Exercise 1 tests run against the workflow unchanged, through `PollTimer`.
- New tests the workflow makes possible: two starts for one Poll give one execution, and every delivery attempt carries the same `Idempotency-Key`.
- `TestClock` still steps past the time limit, because the in-memory clock is a plain sleep. Check this holds with `inMemoryThreshold: 0` on `layerMemory` before building the slide.

**Visual options:**

1. **The test runner.** A terminal with the vitest output: the old five tests and two new ones, green, with the total time under a second.
2. **Same test, new engine.** One test file in the middle; the layer list under it gains `WorkflowEngine.layerMemory` and the test body doesn't change.
3. **The scrubber.** Lecture 2's `TestClock` scrubber, now driving a durable clock: the time limit passes in one step and the journal fills.

**Recommended:** 2. It makes the "nothing changed" point fastest. 1 works if the slot is short.

**Chosen:** both, as two slides: 2 first (`pages/durable/10-tests-in-process.md`, `Dur10v2Margin`) shows the one-line change, then 1 (`pages/durable/10b-tests-run-fast.md`, `Dur10v1TestRunner`) shows the suite running the full workflow in under a second. The "new tests" card moved off slide 2's version, because the runner slide lists those tests.

#### 11. Telemetry for the workflow

**Message:** every activity gets a span, so you verify the workflow with the same agent loop as Block 1.

- The engine names the spans: `TimedPoll.execute` with the `executionId` attribute, one span per activity name, `WorkflowEngine.scheduleClock` for the durable sleep.
- The Exercise 2 metrics still apply. `started = closed + failed` is the check that the run survived. On a durable engine it should hold even with `--evict`.
- Replay shows up as activities that return at once, with no SQL under them. Check what a resumed run's trace looks like (one trace or a new root with a link) before drawing it.
- Closing line: guardrails, tests and telemetry are what made durability cheap enough to do in the prototype.

**Visual options:**

1. **Waterfall of the workflow.** `TraceWaterfall` style: `TimedPoll.execute` with the activity spans below, a `scheduleClock` span and a gap for the wait, then the delivery with one attempt and the key as an attribute.
2. **Before and after traces.** Exercise 2's trace (one `PollTimer.run` span with a failed delivery) above the workflow trace (activities, key, one stored delivery).
3. **Agent loop, revisited.** Lecture 3's metric, trace, log zoom with the new names, ending on the log line "stored once".

**Recommended:** 2. It closes the loop opened on slide 1.

**Chosen:** 3's structure (metric, trace, log) with bigger planes, and 2's before-and-after traces as the trace step. Built as `pages/durable/11-workflow-telemetry.md` with `Dur11v3AgentLoop` and `Dur11Traces`. The workflow trace follows the spike's real span tree (trimmed), with Poll 42's real executionId and key.

### 12. Exercise 3: kickoff and instructions

Same structure as Exercises 1 and 2: a kickoff hero, an instructions slide that points at the handout (`docs/workshops/afternoon/exercises/3-workflow.md`), and a discussion slide. Built in `pages/durable/12-exercise-3.md`; the branches are `exercise/3-workflow` and `exercise/3-workflow-solution` (see `branches.md`).

## Open questions to settle before building slides

- [x] **Engine for Exercise 3.** Settled: `layerMemory`, so Exercise 3 has the durable shape and `--evict` still loses the run; Exercise 4 swaps the engine. The other option was the Cloudflare Durable Object engine in `@effect/platform-cloudflare` (`CloudflareWorkflowEngine`, experimental since 4.1.3), which would make Exercise 3 survive `--evict` and change what Lecture 5 is for.
- [x] **`TestClock` with a durable clock.** Settled by a spike on `effect` 4.2.0: `TestClock.adjust` drives `DurableClock.sleep` with `inMemoryThreshold: 0` on `layerMemory` with no real waiting, as long as the forked workflow has reached the sleep first. The tests wait for it with a `suspended` helper (poll until `Suspended`, as Effect's own workflow tests do), and `TestWebCrypto` covers the hash taken inside `DeliverResults`. Adjusting straight after the fork moves the clock too early and the run hangs.
- [x] **Trace shape after a replay.** Settled by the same spike: one trace. In the Exercise 3 solution `PollTimer.run` stays the root and `TimedPoll.execute` sits under it, with `executionId` on it and on every activity span. With a durable sleep, the first run suspends; the resumed run nests under `WorkflowEngine.scheduleClock` → `WorkflowEngine.deferredDone` and replays from the top, so completed activities show again at 0 ms. Each `Activity.retry` attempt is its own `DeliverResults` span with its own `ResultsSink.deliver` child; a retry schedule adds `Activity.retry/DeliverResults/<n>` and a sleep span between attempts. The engine adds no attempt or key attribute; `Activity.idempotencyKey` (same on every attempt) lands on the span only if the activity annotates it. Under the default 60 s threshold the sleep is an in-memory `DurableClock/TimeLimit` span with no suspend or replay. Each later durable wait nests the resumed run one level deeper, and replaying the TimeLimit sleep once scheduled a second TimeLimit clock (harmless here, cause unconfirmed).
- [x] **The receiver's dedup.** Settled: the Exercise 3 starter's `DevWebhook` skips a repeated `Idempotency-Key`; participants don't write receiver code.
- [ ] **Slide 3's numbers.** Only use a diff size if a spike measures it.
- [x] **`closePoll` on a closed Poll.** Settled: `closePoll` returns early when the Poll isn't active, so a rerun is a no-op.
