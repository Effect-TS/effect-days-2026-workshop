# Workshop branches

The workshop uses branches that sit on top of the main line and are never merged: a demo branch with planted bugs, and a starter and solution branch for each exercise. When the code they build on changes (a rename, a new migration, a change to `WorkshopRoom`), rebase them and check that each one still fails or passes exactly as described here. The slides and docs listed for each branch depend on that.

All of these branches are pushed to `origin` and track it. After a rebase, push them with `git push --force-with-lease`.

## Branch stack

```
main line (t3/separate-web-server-apps until its PR merges; the branches sit on its tip)
├── demo/lsp-bugs
└── exercise/1-timed-poll
    └── exercise/1-timed-poll-solution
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

**Depends on it:** the Live demo slide's notes quote the bugs, the line of bug 5 (117) and the error counts. Update them when a rebase moves a line or changes a count.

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

**Depends on it:** the "Instructions" slide in `apps/slides/slides.md` quotes the branch name, the file paths, the lint error `pnpm check` prints first and the `1 failed · 5 todo` count.

## `exercise/1-timed-poll-solution`

**For:** a reference for facilitators, and for participants who are stuck. The "Instructions" slide's notes point to it, and the "Discussion" slide's notes use `git diff exercise/1-timed-poll exercise/1-timed-poll-solution` to show the whole solution.

**Base:** `exercise/1-timed-poll`.

**Contains:** `layer` in `PollTimer.ts` (with a retried delivery), `layerLogger` (logs one line per delivery with `Effect.log`), and the five tests the starter leaves as `it.todo`.

**Expected results:**

| Command                                      | Result   |
| -------------------------------------------- | -------- |
| `pnpm check`                                 | Passes   |
| `pnpm --filter @workshop/app test PollTimer` | 6 passed |

## Updating the branches

After the main line changes, rebase each branch onto its parent, parents first:

```sh
git rebase <main line> demo/lsp-bugs
git rebase <main line> exercise/1-timed-poll
git rebase exercise/1-timed-poll exercise/1-timed-poll-solution
```

Then, for each branch:

1. Run `pnpm install`, then the commands in its table, and compare the results with what's written there.
2. If a rename or API change reached the branch's files, fix them in the branch's single commit (`git commit --amend`), not in a new commit.
3. If a line number, error message or count changed, update this file and the slides that depend on the branch.

To check a branch without leaving your current checkout, use a temporary worktree: `git worktree add <dir> <branch>`, run the commands there, then `git worktree remove <dir>`.

## Adding a branch

When you add a branch for a new exercise or demo, add it to the stack above and give it a section with the same parts: what it's for, its base, what it contains, its expected results, and what depends on it.
