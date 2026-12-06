# Workshop branches

The workshop uses branches that sit on top of the main line and are never merged: a demo branch with planted bugs, and a starter and solution branch for each exercise. When the code they build on changes (a rename, a new migration, a change to `WorkshopRoom`), rebase them and check that each one still fails or passes exactly as described here. The slides and docs listed for each branch depend on that.

All of these branches are pushed to `origin` and track it. After a rebase, push them with `git push --force-with-lease`.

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

Each branch is a single commit on top of its parent. Keep it that way: it makes `git diff HEAD~1` show exactly what the branch adds, and a rebase has only one commit to replay.

## `demo/lsp-bugs`

**For:** the Live demo at the end of Lecture 1. The step-by-step script is in the speaker notes of the "Live demo" slide in `apps/slides/slides.md`.

**Base:** the main line. **Never merge it.**

**Contains:** five bugs planted in `apps/workshop/src/server/PresenterTokens.ts`, each marked with a `// Bug N:` comment. All five are valid TypeScript.

1. A function that only returns `Effect.gen`, so it gets no span.
2. `try`/`catch` inside a generator, which never sees an Effect failure.
3. `Effect.runPromise` inside a service: a second runtime outside the request's span and logger.
4. The typed SQL error flattened into a global `Error`.
5. `revoke` without `yield*`, so the UPDATE never runs.

**Expected results:**

| Command          | Result                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `pnpm typecheck` | Passes                                                                                   |
| `pnpm lint`      | 7 errors, one or more per bug, including `floating-effect` on bug 5                      |
| `pnpm test`      | 3 failures, all from bug 5: two in `PresenterTokens.test.ts`, one in `Telemetry.test.ts` |

**Depends on it:** the Live demo slide's notes quote the bugs, the line of bug 5 (111) and the error counts. Update them when a rebase moves a line or changes a count.

## `exercise/1-timed-poll`

**For:** Exercise 1, the Timed Poll. See [timed-poll.md](./timed-poll.md#exercise-1-build-and-test-the-service-20m).

**Base:** the main line.

**Contains:**

- `apps/workshop/src/server/PollTimer.ts`: `PollTimerShape` and the `PollTimer` service. No layer, only a comment saying what to build.
- `apps/workshop/src/server/ResultsSink.ts`: `ResultsDeliveryFailed`, `ResultsSinkShape` and the `ResultsSink` service, with a comment asking for `layerLogger`: a sink whose `deliver` logs the results with `Effect.log` instead of sending them. A second comment at the end poses the bonus design question for `layerWebHook`.
- `apps/workshop/test/RecordingResultsSink.ts`: a `ResultsSink` for tests that records deliveries in `DeliveredResults` and can fail the first N calls.
- `apps/workshop/test/PollTimer.test.ts`: one real test ("closes the Poll when the time limit passes") and five `it.todo` tests.

**Expected results:** it must fail, and only because `PollTimer.layer` is missing.

| Command                                      | Result                                                                                                                                                                |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                             | Fails with one error in `PollTimer.test.ts`: property `layer` does not exist on the `PollTimer.ts` module                                                             |
| `pnpm lint`                                  | Fails with two errors in `PollTimer.test.ts`, both from the same missing export: `"layer" not found in imported namespace` first, then `any-unknown-in-error-context` |
| `pnpm --filter @workshop/app test PollTimer` | 1 failed, 5 todo                                                                                                                                                      |
| Every other test file                        | Passes                                                                                                                                                                |

**Depends on it:** the "Instructions" slide in `apps/slides/slides.md` shows the branch name and the short file paths, and its notes say `pnpm check` fails because the test imports `PollTimer.layer` before it exists. The handout quotes the lint error and the `1 failed · 5 todo` count.

## `exercise/1-timed-poll-solution`

**For:** a reference for facilitators, and for participants who are stuck. The "Instructions" slide's notes point to it, and the "Discussion" slide's notes use `git diff exercise/1-timed-poll exercise/1-timed-poll-solution` to show the whole solution.

**Base:** `exercise/1-timed-poll`.

**Contains:** `layer` in `PollTimer.ts` (with a retried delivery), `layerLogger` (logs one line per delivery with `Effect.log`), and the five tests the starter leaves as `it.todo`.

**Expected results:**

| Command                                      | Result   |
| -------------------------------------------- | -------- |
| `pnpm check`                                 | Passes   |
| `pnpm --filter @workshop/app test PollTimer` | 6 passed |

## `exercise/2-telemetry`

**For:** Exercise 2, telemetry for the Timed Poll. See [exercises/2-telemetry.md](./exercises/2-telemetry.md) and [lectures/3-telemetry.md](./lectures/3-telemetry.md#exercise-2-how-the-lecture-feeds-it).

**Base:** `exercise/1-timed-poll-solution`.

**Contains:**

- `packages/domain/src/Api.ts`: `startTimedPoll` (`POST /api/facilitator/polls/:pollId/timer`, payload `{ seconds }`, answers `202`) in the Facilitator group, and a `dev` group with `POST /api/dev/webhook` and `POST /api/dev/evict`. `TimedPollSeconds` (1 to 3600) is in `Polling.ts`.
- `apps/workshop/src/server/TimedPolls.ts`: the `TimedPolls` service. `start` checks the Poll exists (a missing one is a 404), then schedules `PollTimer.run`; `evict` drops every running timer. `TimedPollsLayer` runs timers in-process for tests.
- `apps/workshop/src/server/WorkshopObject.ts`: builds `PollTimer` over the configured sink and runs it with `state.waitUntil`, like `LiveUpdates`. `evict` calls `state.abort()`, and `WorkshopObjectClient.ts` swallows the `RpcCallError` that follows.
- `apps/workshop/src/server/ResultsSink.ts`: `layerWebHook` (`HttpClient`, 1-second timeout per attempt, every failure becomes `ResultsDeliveryFailed`, a comment on trace propagation), `webhookUrl` (`RESULTS_WEBHOOK_URL`, defaulting to the dev receiver under `alchemy dev`) and `layerFromUrl` (`layerLogger` when no URL is set, as in production).
- `apps/workshop/src/server/DevWebhook.ts`: the dev receiver. It logs `Webhook stored Poll N …`, counts `workshop.webhook.received`, and answers after 1.5 seconds when cold (no delivery in the last 5 seconds).
- `apps/workshop/src/server/Telemetry.ts`: the `webhookReceived` counter and `Telemetry.value`, which reads a metric with the `isolate` label that `count` and `record` add.
- `apps/workshop/scripts/timed-poll.ts` and `pnpm timed-poll`: starts a Timed Poll (`--seconds`, default 10) on a Poll of its own, with `--evict` halfway through, then waits and prints the Poll's status. It reuses the first Poll in its Presentation unless `--new-poll` is passed: `pnpm timed-poll --new-poll` adds a fresh Poll for each run. Exercise 3 needs that flag, because a second workflow run on the same Poll attaches to the finished one.
- Tests: `test/TimedPolls.test.ts` and `test/ResultsSink.test.ts`, `TestApp` options `dev` and `resultsSink`, and in `test/PollTimer.test.ts` a fresh `MetricRegistry` per test and five `it.todo` tests for the step 1 metrics.

**Expected results:** nothing fails; step 1 is adding instrumentation.

| Command                                      | Result              |
| -------------------------------------------- | ------------------- |
| `pnpm check`                                 | Passes              |
| `pnpm test`                                  | Passes, with 5 todo |
| `pnpm --filter @workshop/app test PollTimer` | 6 passed, 5 todo    |

**Depends on it:** the handout's "What's already there" and Names, the lecture doc's "The starter adds", and the notes of the "Instructions" slide in `apps/slides/pages/telemetry/12-exercise-2.md`.

## `exercise/2-telemetry-solution`

**For:** a reference for step 1 of Exercise 2. The handout's "If you're stuck" and the "Instructions" slide's notes point to it.

**Base:** `exercise/2-telemetry`.

**Contains:** `PollTimer.run` as a root span (`root: true`, linked to the caller's span, `workshop.poll.id` on the span), the counters `workshop.timed_polls.started`, `.closed` and `.failed`, one `workshop.timed_polls.deliveries` count per run (`outcome`: `ok`, `retried` or `failed`), `workshop.timed_polls.delivery.duration` per attempt, and the five tests the starter leaves as `it.todo`.

**Expected results:**

| Command                                      | Result    |
| -------------------------------------------- | --------- |
| `pnpm check`                                 | Passes    |
| `pnpm --filter @workshop/app test PollTimer` | 11 passed |

## `exercise/3-workflow`

**For:** Exercise 3, the Timed Poll as a Workflow. See [exercises/3-workflow.md](./exercises/3-workflow.md) and [lectures/4-durable-workflows.md](./lectures/4-durable-workflows.md).

**Base:** `exercise/2-telemetry-solution`.

**Contains:**

- `apps/workshop/src/server/TimedPoll.ts`: the `TimedPoll` Workflow contract (`Workflow.make`, keyed by the Poll id) and a placeholder `layer: Layer.Layer<never, never, WorkflowEngine | WorkshopRoom | ResultsSink> = Layer.empty`, with a TODO for `TimedPoll.toLayer(...)`.
- `apps/workshop/src/server/ResultsSink.ts`: `deliver(snapshot, options?)` with `DeliverOptions`, `{ readonly idempotencyKey: string }`. `layerWebHook` sends the key as the `Idempotency-Key` header.
- `packages/domain/src/Api.ts` and `apps/workshop/src/server/Api.ts`: `receiveWebhook` declares an optional `idempotency-key` header and passes it to the receiver.
- `apps/workshop/src/server/DevWebhook.ts`: dedupes on the key. A repeated key isn't stored or counted, and logs `Webhook skipped Poll N: Idempotency-Key <key> already stored`. A delivery without the header is stored every time.
- `apps/workshop/src/server/TimedPolls.ts`: `TimedPollsLayer(timers)` takes the layer that builds `PollTimer` and what it runs on, and rebuilds it on `evict`, so an evicted engine's runs are dropped, as in an evicted Durable Object.
- `apps/workshop/test/RecordingResultsSink.ts`: `DeliveryAttempts`, a `Ref<ReadonlyArray<{ idempotencyKey: string | undefined }>>` with every attempt's key, failed ones too.
- `apps/workshop/test/Suspended.ts`: `suspended(input)`, which waits until the run for a Poll has suspended on its durable sleep.
- `apps/workshop/test/TestWebCrypto.ts`: a `WebCrypto` layer whose SHA-256 answers from an already-resolved promise, so the key hash inside `DeliverResults` doesn't leave retry sleeps behind the `TestClock`. The `PollTimer` test layer provides it.
- Tests: `TestApp` builds `TimedPollsLayer(PollTimer.layer)`, the Timed Polls tests wait with `TestApp.delivered` before moving the clock, a new test checks the receiver stores a repeated key once, `ResultsSink.test.ts` checks the header, and `test/TimedPoll.test.ts` has two `it.todo` tests.

**Expected results:** nothing fails; the placeholder layer is empty and nothing uses it yet.

| Command                                                | Result                                                                                          |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `pnpm check`                                           | Passes                                                                                          |
| `pnpm test`                                            | Passes. `@workshop/app`: 284 passed, 2 todo                                                     |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 18 passed, 2 todo. The filter also matches `TimedPolls.test.ts`; `TimedPoll.test.ts` is skipped |

**Depends on it:** the handout's "Before you start" counts, "What's already there", Names, and the Step 2 snippets (the `PollTimer` test layer and the `TestApp` change), and the notes of the "Instructions" slide in `apps/slides/pages/durable/12-exercise-3.md`.

## `exercise/3-workflow-solution`

**For:** a reference for Exercise 3. The handout's "If you're stuck" and the "Instructions" slide's notes point to it.

**Base:** `exercise/3-workflow`.

**Contains:**

- `TimedPoll.layer` with `TimedPoll.toLayer`: the activities `ActivatePoll`, `ClosePoll`, `SnapshotResults` and `DeliverResults` around a `DurableClock.sleep` named `TimeLimit` (`inMemoryThreshold: 0`). `DeliverResults` sends `Activity.idempotencyKey("DeliverResults")` on every attempt, annotates its span with it, and is retried with `Activity.retry`. `started` is counted at the start of `ActivatePoll`, `closed` at the end of the body and `failed` with `Effect.tapError` on the body, the delivery duration and the `ok` or `retried` outcome inside `DeliverResults`, and the `failed` outcome after `Activity.retry`.
- `PollTimer.run` calls `TimedPoll.execute` inside its Exercise 2 root span, with the engine provided from `PollTimer.make`.
- `WorkshopObject.ts`, `TestApp.ts` and the `PollTimer` test layer run it on `WorkflowEngine.layerMemory`. Each `PollTimer` test that moves the `TestClock` first calls `suspended`, and the two `TimedPoll` tests are written.

**Expected results:**

| Command                                                | Result                              |
| ------------------------------------------------------ | ----------------------------------- |
| `pnpm check`                                           | Passes                              |
| `pnpm test`                                            | Passes. `@workshop/app`: 286 passed |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 20 passed                           |

**Depends on it:** the handout's Step 2 snippets and "If you're stuck", and the Step 3 "Done when" counts.

## `exercise/4-cluster`

**For:** Exercise 4, backing the Timed Poll's Workflow with Effect Cluster. See [exercises/4-cluster.md](./exercises/4-cluster.md) and [lectures/5-durable-runtime.md](./lectures/5-durable-runtime.md).

**Base:** `exercise/3-workflow-solution`.

**Contains:**

- `apps/workshop/src/server/ClusterEngine.ts`: `layer: Layer.Layer<WorkflowEngine, never, SqlClient>`, a placeholder that is still `WorkflowEngine.layerMemory`, with a TODO naming `ClusterWorkflowEngine.layer`, `SingleRunner.layer`, `Digest` and `entityMessagePollInterval`.
- `apps/workshop/src/server/WakeAlarm.ts`: the Durable Object's single alarm, modelled on Effect's Cloudflare cluster runtime. `armBy` only moves it earlier; `onAlarm` logs `WorkshopObject alarm: resuming due workflows`, waits until nothing in `cluster_messages` is due, then re-arms from the unprocessed rows (earliest `deliver_at`, or a 5-second heartbeat while rows without one are pending) or deletes the alarm.
- `apps/workshop/src/server/WorkshopObject.ts`: `startTimedPoll` arms the alarm for the time limit plus 500 ms, `alarm` runs `onAlarm`, and `WorkshopObjectShape` has an optional `alarm` typed `Cloudflare.DurableObjectShape["alarm"]`. The services are built under `Alchemy.Telemetry.provideProcessTelemetry()`, so the engine's fibers export their spans. The engine is still `WorkflowEngine.layerMemory`.
- `apps/workshop/src/server/TimedPolls.ts`: `TimedPollsLayer(timers)` accepts a timers layer that needs `SqlClient`.
- `apps/workshop/test/TestApp.ts`: a `workflowEngine` option, `WorkflowEngine.layerMemory` by default.
- `apps/workshop/test/TimedPoll.test.ts`: `"a restart mid-wait finishes the run once"`, against `ClusterEngine.layer`, with a bounded poll loop.
- `apps/workshop/test/TimedPolls.test.ts`: the eviction test renamed to `"evicting keeps a running Timed Poll, which closes on time"`, built with `workflowEngine: ClusterEngine.layer` and expecting `closed`.

**Expected results:** the two tests above fail, and only those, because `ClusterEngine.layer` is still in memory.

| Command                                                | Result                                                                                                                                                            |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                           | Passes                                                                                                                                                            |
| `pnpm test`                                            | `@workshop/app`: 2 failed, 285 passed. The restart test fails with `TimedPoll <id> never completed`, the eviction test with `expected 'active' to equal 'closed'` |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 2 failed, 19 passed                                                                                                                                               |

**Depends on it:** the handout's "Before you start" counts, "What's already there" and Names, Lecture 5's "The starter adds", and the notes of the "Instructions" slide in `apps/slides/pages/runtime/07-exercise-4.md`.

## `exercise/4-cluster-solution`

**For:** a reference for Exercise 4. The handout's "If you're stuck" points to it.

**Base:** `exercise/4-cluster`.

**Contains:** `ClusterEngine.layer` as `ClusterWorkflowEngine.layer` on `SingleRunner.layer({ runnerStorage: "memory", shardingConfig: { entityMessagePollInterval: "1 second" } })` with `Digest.layerWebCrypto` and `Layer.orDie`, and `WorkshopObject.ts` providing `ClusterEngine.layer` in place of `WorkflowEngine.layerMemory`. `TimedPoll.ts` is unchanged.

**Expected results:**

| Command                                                | Result                              |
| ------------------------------------------------------ | ----------------------------------- |
| `pnpm check`                                           | Passes                              |
| `pnpm test`                                            | Passes. `@workshop/app`: 287 passed |
| `pnpm --filter @workshop/app test PollTimer TimedPoll` | 21 passed                           |
| `pnpm timed-poll --new-poll --evict` under `pnpm dev`  | `Poll N closed.`                    |

**Depends on it:** the handout's Step 1 and Step 2 "Done when" counts and "If you're stuck".

## Updating the branches

After the main line changes, rebase each branch onto its parent, parents first:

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

Then, for each branch:

1. Run `pnpm install`, then the commands in its table, and compare the results with what's written there.
2. If a rename or API change reached the branch's files, fix them in the branch's single commit (`git commit --amend`), not in a new commit.
3. If a line number, error message or count changed, update this file and the slides that depend on the branch.

To check a branch without leaving your current checkout, use a temporary worktree: `git worktree add <dir> <branch>`, run the commands there, then `git worktree remove <dir>`.

## Adding a branch

When you add a branch for a new exercise or demo, add it to the stack above and give it a section with the same parts: what it's for, its base, what it contains, its expected results, and what depends on it.
