# Workshop branches

The workshop keeps nine branches on top of the main line without ever merging them: one demo branch with planted bugs, and a starter and solution pair for each of the four exercises. Whenever the underlying code changes, such as a rename, a new migration, or an edit to `WorkshopRoom`, rebase these branches and verify that every check still passes or fails as listed below. The slides, handouts, and lecture notes listed under each branch rely on those exact outcomes.

Every branch here lives on `origin` and tracks it. After rebasing, push them with `git push --force-with-lease`.

## Branch stack

```
main line
├── demo/lsp-bugs
└── exercise/1-timed-poll
    └── exercise/1-timed-poll-solution
        └── exercise/2-telemetry
            └── exercise/2-telemetry-solution
                └── exercise/3-workflow
                    └── exercise/3-workflow-solution
                        └── exercise/4-cluster
                            └── exercise/4-cluster-solution
```

Each branch holds a single commit on top of its parent. Keep it to one commit so `git diff HEAD~1` shows everything the branch adds and a rebase only replays one commit.

## `demo/lsp-bugs`

- **For.** Live demo at the end of Lecture 1. The step-by-step script lives in the speaker notes of the "Live demo" slide in `apps/slides/slides.md`.
- **Base.** Main line. **Never merge it.**
- **Depends on it.** The "Live demo" slide notes in `apps/slides/slides.md` and the [lsp-demo.md](./lsp-demo.md) handout quote these bugs, line 111 for bug 5, the lint rule names, and the error counts. Update both when a rebase moves a line or changes a count.

**Contains.** Five bugs planted in `apps/workshop/src/server/PresenterTokens.ts`, each marked with a `// Bug N:` comment. All five compile as valid TypeScript:

1. A function that only returns `Effect.gen`, so it gets no span.
2. A `try`/`catch` inside a generator, which never sees an Effect failure.
3. `Effect.runPromise` inside a service, which starts a second runtime outside the request's span and logger.
4. The typed SQL error flattened into a global `Error`.
5. `revoke` called without `yield*`, so the UPDATE never runs.

**Expected results.**

| Command          | Result                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------- |
| `pnpm typecheck` | Passes                                                                                      |
| `pnpm lint`      | 7 errors, one or more per bug, including `floating-effect` on bug 5                         |
| `pnpm test`      | 3 failures, all from bug 5, two in `PresenterTokens.test.ts` and one in `Telemetry.test.ts` |

## `exercise/1-timed-poll`

- **For.** Starter branch for Exercise 1, the Timed Poll. See [exercises/1-timed-poll.md](./exercises/1-timed-poll.md) and [timed-poll.md](../../internal/timed-poll.md#exercise-1-build-and-test-the-service-20m).
- **Base.** Main line. **Never merge it.**
- **Depends on it.** The "Instructions" slide in `apps/slides/slides.md` shows this branch name and short file paths, its notes state that `pnpm check` fails because the test imports `PollTimer.layer` before it exists, and the Exercise 1 handout quotes the lint error and the `1 failed, 5 todo` count.

**Contains.**

- `apps/workshop/src/server/PollTimer.ts`: `PollTimerShape` and the `PollTimer` service, with no layer and a comment explaining what to build.
- `apps/workshop/src/server/ResultsSink.ts`: `ResultsDeliveryFailed`, `ResultsSinkShape`, and the `ResultsSink` service, with one comment asking for `layerLogger` (logging with `Effect.log` instead of sending) and a second comment at the end posing the bonus design question for `layerWebHook`.
- `apps/workshop/test/RecordingResultsSink.ts`: a test `ResultsSink` that records deliveries in `DeliveredResults` and can fail the first N calls.
- `apps/workshop/test/PollTimer.test.ts`: one real test, "closes the Poll when the time limit passes", which also checks the sink received exactly one delivery, and five `it.todo` tests.

**Expected results.** Must fail, and only because `PollTimer.layer` is missing.

| Command                                      | Result                                                                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm typecheck`                             | Fails with one error in `PollTimer.test.ts` because property `layer` does not exist on the `PollTimer.ts` module                                                   |
| `pnpm lint`                                  | Fails with two errors in `PollTimer.test.ts` from the same missing export, first `"layer" not found in imported namespace` and then `any-unknown-in-error-context` |
| `pnpm --filter @workshop/app test PollTimer` | 1 failed, 5 todo                                                                                                                                                   |
| Every other test file                        | Passes                                                                                                                                                             |

## `exercise/1-timed-poll-solution`

- **For.** Reference solution for Exercise 1, for facilitators and stuck participants.
- **Base.** `exercise/1-timed-poll`. **Never merge it.**
- **Depends on it.** The "Instructions" slide notes in `apps/slides/slides.md` and the Exercise 1 handout's "If you're stuck" section point to it, and the "Discussion" slide notes run `git diff exercise/1-timed-poll origin/exercise/1-timed-poll-solution` to show the whole solution.

**Contains.**

- `apps/workshop/src/server/PollTimer.ts`: exports `layer` with retried delivery.
- `apps/workshop/src/server/ResultsSink.ts`: exports `layerLogger` to log one line per delivery with `Effect.log`.
- `apps/workshop/test/PollTimer.test.ts`: fills in the five `it.todo` tests from the starter and drops the starter's `// Step 1: make this test pass.` comment.

**Expected results.**

| Command                                      | Result   |
| -------------------------------------------- | -------- |
| `pnpm check`                                 | Passes   |
| `pnpm --filter @workshop/app test PollTimer` | 6 passed |

## `exercise/2-telemetry`

- **For.** Starter branch for Exercise 2, telemetry for the Timed Poll. See [exercises/2-telemetry.md](./exercises/2-telemetry.md) and [lectures/3-telemetry.md](../../internal/lectures/3-telemetry.md#exercise-2-how-the-lecture-feeds-it).
- **Base.** `exercise/1-timed-poll-solution`. **Never merge it.**
- **Depends on it.** The Exercise 2 handout's "What's already there" and "Names" sections, Lecture 3's "The starter adds" section, and the "Instructions" slide notes in `apps/slides/pages/telemetry/12-exercise-2.md`.

**Contains.**

- `packages/domain/src/Api.ts` and `packages/domain/src/Polling.ts`: add `startTimedPoll` to the Facilitator group as `POST /api/facilitator/polls/:pollId/timer` taking `{ seconds }` and answering `202`, add a `dev` group with `POST /api/dev/webhook` and `POST /api/dev/evict`, and define `TimedPollSeconds` from 1 to 3600.
- `apps/workshop/src/server/TimedPolls.ts`: adds the `TimedPolls` service. `start` checks that the Poll exists, returning a 404 if missing, then schedules `PollTimer.run`. `evict` drops every running timer, and `TimedPollsLayer` runs timers in-process for tests.
- `apps/workshop/src/server/WorkshopObject.ts` and `apps/workshop/src/server/WorkshopObjectClient.ts`: build `PollTimer` over the configured sink and run it with `state.waitUntil`, matching `LiveUpdates`. `evict` calls `state.abort()`, and `WorkshopObjectClient.ts` swallows the `RpcCallError` that follows.
- `apps/workshop/src/server/ResultsSink.ts`: adds `layerWebHook` (posts through `HttpClient` with a 1-second timeout per attempt, turns every failure into `ResultsDeliveryFailed`, includes a comment on trace propagation), `webhookUrl` (reads `RESULTS_WEBHOOK_URL` and defaults to the dev receiver under `alchemy dev`), and `layerFromUrl` (falls back to `layerLogger` when no URL is set, as in production).
- `apps/workshop/src/server/DevWebhook.ts`: implements the dev receiver. Logs `Webhook stored Poll N …`, counts `workshop.webhook.received`, and waits 1.5 seconds before answering when cold, meaning no delivery arrived in the last 5 seconds.
- `apps/workshop/src/server/Telemetry.ts`: adds the `webhookReceived` counter and `Telemetry.value`, which reads a metric with the `isolate` label that `count` and `record` add.
- `apps/workshop/scripts/timed-poll.ts` and `pnpm timed-poll`: start a Timed Poll on its own Poll, taking `--seconds` with a default of 10 and an optional `--evict` halfway through, then wait and print the Poll's status. Reuses the first Poll in its Presentation unless `--new-poll` is passed, in which case `pnpm timed-poll --new-poll` adds a fresh Poll for each run. Exercise 3 needs `--new-poll` because a second workflow run on the same Poll attaches to the finished one.
- `apps/workshop/test/`: adds `TimedPolls.test.ts` and `ResultsSink.test.ts`, adds `dev` and `resultsSink` options to `TestApp.ts`, and updates `PollTimer.test.ts` with a fresh `MetricRegistry` per test and five `it.todo` tests for the step 1 metrics.

**Expected results.** Nothing should fail here, since step 1 adds instrumentation.

| Command                                      | Result              |
| -------------------------------------------- | ------------------- |
| `pnpm check`                                 | Passes              |
| `pnpm test`                                  | Passes, with 5 todo |
| `pnpm --filter @workshop/app test PollTimer` | 6 passed, 5 todo    |

## `exercise/2-telemetry-solution`

- **For.** Reference solution for step 1 of Exercise 2.
- **Base.** `exercise/2-telemetry`. **Never merge it.**
- **Depends on it.** The Exercise 2 handout's "If you're stuck" section and the "Instructions" slide notes in `apps/slides/pages/telemetry/12-exercise-2.md`.

**Contains.**

- `apps/workshop/src/server/PollTimer.ts` and `apps/workshop/src/server/Telemetry.ts`: wrap `PollTimer.run` in a root span with `root: true`, linked to the caller's span and annotated with `workshop.poll.id`. Add counters `workshop.timed_polls.started`, `.closed`, and `.failed`, record one `workshop.timed_polls.deliveries` count per run with `outcome` set to `ok`, `retried`, or `failed`, and measure `workshop.timed_polls.delivery.duration` on each attempt.
- `apps/workshop/test/PollTimer.test.ts`: fills in the five `it.todo` tests from the starter.

**Expected results.**

| Command                                      | Result    |
| -------------------------------------------- | --------- |
| `pnpm check`                                 | Passes    |
| `pnpm --filter @workshop/app test PollTimer` | 11 passed |

## `exercise/3-workflow`

- **For.** Starter branch for Exercise 3, turning the Timed Poll into a Workflow. See [exercises/3-workflow.md](./exercises/3-workflow.md) and [lectures/4-durable-workflows.md](../../internal/lectures/4-durable-workflows.md).
- **Base.** `exercise/2-telemetry-solution`. **Never merge it.**
- **Depends on it.** The Exercise 3 handout's "Before you start" counts, "What's already there", "Names", and Step 2 snippets for the `PollTimer` test layer and `TestApp` change, along with the "Instructions" slide notes in `apps/slides/pages/durable/12-exercise-3.md`.

**Contains.**

- `apps/workshop/src/server/TimedPoll.ts`: defines the `TimedPoll` Workflow contract with `Workflow.make`, keyed by the Poll id, and exports a placeholder `layer: Layer.Layer<never, never, WorkflowEngine | WorkshopRoom | ResultsSink> = Layer.empty` with a TODO for `TimedPoll.toLayer(...)`.
- `apps/workshop/src/server/ResultsSink.ts`: updates `deliver(snapshot, options?)` to accept `DeliverOptions`, typed as `{ readonly idempotencyKey: string }`. `layerWebHook` sends that key as the `Idempotency-Key` header.
- `packages/domain/src/Api.ts` and `apps/workshop/src/server/Api.ts`: add an optional `idempotency-key` header to `receiveWebhook` and pass it to the receiver.
- `apps/workshop/src/server/DevWebhook.ts`: deduplicates deliveries by key. When a key repeats, it skips storing and counting it and logs `Webhook skipped Poll N: Idempotency-Key <key> already stored`. Without the header, it stores the delivery every time.
- `apps/workshop/src/server/TimedPolls.ts`: changes `TimedPollsLayer(timers)` to take the layer that builds `PollTimer` and what it runs on, rebuilding it on `evict` so dropping the evicted engine's runs mirrors how an evicted Durable Object behaves.
- `apps/workshop/test/RecordingResultsSink.ts`: adds `DeliveryAttempts`, a `Ref<ReadonlyArray<{ idempotencyKey: string | undefined }>>` recording the key from every attempt, including failed ones.
- `apps/workshop/test/Suspended.ts`: adds `suspended(input)`, which waits until the run for a Poll has suspended on its durable sleep.
- `apps/workshop/test/TestWebCrypto.ts`: provides a `WebCrypto` layer whose SHA-256 answers from an already-resolved promise, so the key hash inside `DeliverResults` does not leave retry sleeps behind `TestClock`. The `PollTimer` test layer provides it.
- `apps/workshop/test/`: updates `TestApp.ts` to build `TimedPollsLayer(PollTimer.layer)`, updates `TimedPolls.test.ts` to wait with `TestApp.delivered` before moving the clock and adds a test verifying repeated keys are stored once, updates `ResultsSink.test.ts` to check the header, and adds `TimedPoll.test.ts` with two `it.todo` tests.

**Expected results.** Nothing should fail here, because the placeholder layer is empty and nothing uses it yet.

| Command                                                | Result                                                                                              |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `pnpm check`                                           | Passes                                                                                              |
| `pnpm test`                                            | Passes. `@workshop/app` reports 284 passed, 2 todo                                                  |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 18 passed, 2 todo. The filter also matches `TimedPolls.test.ts`, and `TimedPoll.test.ts` is skipped |

## `exercise/3-workflow-solution`

- **For.** Reference solution for Exercise 3.
- **Base.** `exercise/3-workflow`. **Never merge it.**
- **Depends on it.** The Exercise 3 handout's Step 2 snippets, "If you're stuck" section, and Step 3 "Done when" counts, plus the "Instructions" slide notes in `apps/slides/pages/durable/12-exercise-3.md`.

**Contains.**

- `apps/workshop/src/server/TimedPoll.ts`: implements `TimedPoll.layer` with `TimedPoll.toLayer`, wrapping `ActivatePoll`, `ClosePoll`, `SnapshotResults`, and `DeliverResults` around a `DurableClock.sleep` named `TimeLimit` with `inMemoryThreshold: 0`. `DeliverResults` sends `Activity.idempotencyKey("DeliverResults")` on every attempt, annotates its span with that key, and retries through `Activity.retry`. Counts `started` at the start of `ActivatePoll`, `closed` at the end of the body, and `failed` through `Effect.tapError` on the body. Inside `DeliverResults`, records delivery duration and the `ok` or `retried` outcome, and after `Activity.retry`, records the `failed` outcome.
- `apps/workshop/src/server/PollTimer.ts`: routes `PollTimer.run` through `TimedPoll.execute` inside its Exercise 2 root span, using the engine provided from `PollTimer.make`.
- `apps/workshop/src/server/WorkshopObject.ts`, `apps/workshop/test/TestApp.ts`, `apps/workshop/test/PollTimer.test.ts`, and `apps/workshop/test/TimedPoll.test.ts`: run the workflow on `WorkflowEngine.layerMemory`. Each `PollTimer` test that moves `TestClock` calls `suspended` first, and `TimedPoll.test.ts` implements its two tests.

**Expected results.**

| Command                                                | Result                                     |
| ------------------------------------------------------ | ------------------------------------------ |
| `pnpm check`                                           | Passes                                     |
| `pnpm test`                                            | Passes. `@workshop/app` reports 286 passed |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 20 passed                                  |

## `exercise/4-cluster`

- **For.** Starter branch for Exercise 4, backing the Timed Poll's Workflow with Effect Cluster. See [exercises/4-cluster.md](./exercises/4-cluster.md) and [lectures/5-durable-runtime.md](../../internal/lectures/5-durable-runtime.md).
- **Base.** `exercise/3-workflow-solution`. **Never merge it.**
- **Depends on it.** The Exercise 4 handout's "Before you start" counts, "What's already there", and "Names" sections, Lecture 5's "The starter adds" section, and the "Instructions" slide notes in `apps/slides/pages/runtime/07-exercise-4.md`.

**Contains.**

- `apps/workshop/src/server/ClusterEngine.ts`: exports a placeholder `layer: Layer.Layer<WorkflowEngine, never, SqlClient>` still pointing to `WorkflowEngine.layerMemory`, with a TODO naming `ClusterWorkflowEngine.layer`, `SingleRunner.layer`, `Digest`, and `entityMessagePollInterval`.
- `apps/workshop/src/server/WakeAlarm.ts`: manages the Durable Object's single alarm, modelled on Effect's Cloudflare cluster runtime. `armBy` only moves the alarm earlier. `onAlarm` logs `WorkshopObject alarm: resuming due workflows`, waits until nothing in `cluster_messages` is due, and then deletes the alarm or re-arms it from the unprocessed rows using the earliest `deliver_at`, or a 5-second heartbeat while rows without a `deliver_at` remain pending.
- `apps/workshop/src/server/WorkshopObject.ts`: arms the alarm in `startTimedPoll` for the time limit plus 500 ms, delegates `alarm` to `onAlarm`, adds an optional `alarm` field typed `Cloudflare.DurableObjectShape["alarm"]` to `WorkshopObjectShape`, and builds the services under `Alchemy.Telemetry.provideProcessTelemetry()` so the engine's fibers export their spans, while keeping the engine on `WorkflowEngine.layerMemory`.
- `apps/workshop/src/server/TimedPolls.ts`: updates `TimedPollsLayer(timers)` to accept a timers layer that needs `SqlClient`.
- `apps/workshop/test/TestApp.ts`: adds a `workflowEngine` option that defaults to `WorkflowEngine.layerMemory`.
- `apps/workshop/test/TimedPoll.test.ts`: adds `"a restart mid-wait finishes the run once"`, running against `ClusterEngine.layer` with a bounded poll loop.
- `apps/workshop/test/TimedPolls.test.ts`: renames the eviction test to `"evicting keeps a running Timed Poll, which closes on time"`, builds it with `workflowEngine: ClusterEngine.layer`, and expects `closed`.

**Expected results.** Only the two tests above should fail, because `ClusterEngine.layer` is still in memory.

| Command                                                | Result                                                                                                                                                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                           | Passes                                                                                                                                                                             |
| `pnpm test`                                            | `@workshop/app` reports 2 failed, 285 passed. The restart test fails with `TimedPoll <id> never completed`, and the eviction test fails with `expected 'active' to equal 'closed'` |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 2 failed, 19 passed                                                                                                                                                                |

## `exercise/4-cluster-solution`

- **For.** Reference solution for Exercise 4.
- **Base.** `exercise/4-cluster`. **Never merge it.**
- **Depends on it.** The Exercise 4 handout's Step 1 and Step 2 "Done when" counts and "If you're stuck" section.

**Contains.**

- `apps/workshop/src/server/ClusterEngine.ts`: implements `layer` with `ClusterWorkflowEngine.layer` on `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })`, wired with `Digest.layerWebCrypto` and `Layer.orDie`.
- `apps/workshop/src/server/WorkshopObject.ts`: swaps in `ClusterEngine.layer` in place of `WorkflowEngine.layerMemory`. `TimedPoll.ts` stays unchanged.

**Expected results.**

| Command                                                | Result                                     |
| ------------------------------------------------------ | ------------------------------------------ |
| `pnpm check`                                           | Passes                                     |
| `pnpm test`                                            | Passes. `@workshop/app` reports 287 passed |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 21 passed                                  |
| `pnpm timed-poll --new-poll --evict` under `pnpm dev`  | `Poll N closed.`                           |

## Updating the branches

When the main line changes:

1. Rebase each branch onto its parent, parents first:

   ```sh
   git rebase <main line> demo/lsp-bugs
   git rebase <main line> exercise/1-timed-poll
   git rebase exercise/1-timed-poll exercise/1-timed-poll-solution
   git rebase exercise/1-timed-poll-solution exercise/2-telemetry
   git rebase exercise/2-telemetry exercise/2-telemetry-solution
   git rebase exercise/2-telemetry-solution exercise/3-workflow
   git rebase exercise/3-workflow exercise/3-workflow-solution
   git rebase exercise/3-workflow-solution exercise/4-cluster
   git rebase exercise/4-cluster exercise/4-cluster-solution
   ```

2. For each branch, run `pnpm install`, then run the commands in its expected results table and compare the output with what's recorded there.
3. If a rename or API change reached the branch's files, fix it by amending the branch's single commit with `git commit --amend` instead of adding a new commit.
4. If a line number, error message, or count changed, update this file and the slides, exercise handouts, and lecture notes that depend on the branch.
5. Push the rebased branches with `git push --force-with-lease`.

To check a branch without leaving your current checkout, create a temporary worktree with `git worktree add <dir> <branch>`, run the commands there, and clean up with `git worktree remove <dir>`.

## Adding a branch

1. Add the branch to the stack diagram under [Branch stack](#branch-stack).
2. Add a section for it with the same fields in the same order: **For**, **Base**, **Depends on it**, **Contains**, and **Expected results**.
3. Add its rebase command to step 1 of [Updating the branches](#updating-the-branches).
