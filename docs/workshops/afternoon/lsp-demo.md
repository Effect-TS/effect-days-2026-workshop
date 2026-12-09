# Demo: Effect rules that say no

## What you'll see

At the end of Lecture 1, Max switches to `demo/lsp-bugs`, a branch that plants five bugs in the app's `PresenterTokens` service, the service that issues, lists, revokes, and verifies the Presenter Tokens a Slidev deck uses to drive live Polls. Every bug is valid TypeScript, so `pnpm typecheck` passes. The Effect rules in `pnpm lint` catch all five and name the fix for each one.

The demo takes about 5 minutes. You can watch, or follow along in your own checkout with the steps below. Nothing here is graded, and nothing carries over into Exercise 1.

## Before you start

From the repo root on the main line, install dependencies and confirm the checks pass:

```bash
pnpm install
pnpm check
```

`pnpm install` ends with `Packages awaiting approval: @slidev/cli skills` and a suggestion to run `pnpm approve`. You can ignore it.

## The five bugs

All five live in `apps/workshop/src/server/PresenterTokens.ts`, each marked with a `// Bug N:` comment.

| Bug | Where    | What's wrong                                                                                        | Lint rule                                                  |
| --- | -------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1   | `hash`   | A function that only returns `Effect.gen`, so it gets no span.                                      | `effect-fn-opportunity`, `unnecessary-effect-gen`          |
| 2   | `create` | A `try`/`catch` inside a generator, which never sees an Effect failure.                             | `try-catch-in-effect-gen`                                  |
| 3   | `create` | `Effect.runPromise` inside a service, which starts a second runtime outside the request's span.     | `run-effect-inside-effect`                                 |
| 4   | `list`   | The typed SQL error flattened into a global `Error`.                                                | `global-error-in-effect-failure`, `catch-all-to-map-error` |
| 5   | `revoke` | The UPDATE is missing `yield*`, so it never runs and a revoked token keeps working. A security bug. | `floating-effect`                                          |

## Steps

### Step 1: Tour the guardrails

Stay on the main line and open each piece from the lecture:

- `AGENTS.md`: short, and routes the agent to the right guide for each area instead of inlining rules.
- `.repos/`: Effect and Alchemy source vendored with `git subtree` and pinned to the installed versions. Start with `.repos/effect/LLMS.md`.
- `tsconfig.base.json`: the `@effect/language-service` plugin block. `"diagnostics": false` leaves Effect rules to `pnpm lint`, so `pnpm check` doesn't run them twice.
- `.oxlintrc.json`: `"extends"` pulls in the strict `effecttsgo/*` preset. The unstable and experimental API rules are off on purpose, with a comment saying why.
- `package.json` and `.github/workflows/check.yml`: `pnpm check` runs `pnpm fmt && pnpm lint && pnpm typecheck`, and CI runs the same commands.

### Step 2: Switch to the demo branch

```bash
git switch demo/lsp-bugs
git diff HEAD~1
```

The diff is the whole branch: one file, five `// Bug N:` comments.

### Step 3: Plain TypeScript says yes

```bash
pnpm typecheck
```

It passes. Without the Effect rules, an agent sees nothing wrong.

### Step 4: Effect says no

```bash
pnpm lint
```

It fails with 7 `effecttsgo(...)` errors, all in `PresenterTokens.ts`, at least one per bug. Find `floating-effect` on line 111: that's the revoke UPDATE that never runs.

`pnpm test` also catches bug 5, with 3 failures across `PresenterTokens.test.ts` and `Telemetry.test.ts`. Lint got there first, in seconds, and named the exact line.

### Step 5: Switch the rules off and on

1. Comment out the `"extends"` line in `.oxlintrc.json` and run `pnpm lint`. It's clean, with the same five bugs still in the file.
2. Restore the line and run `pnpm lint` again. The 7 errors are back.
3. Set `"diagnostics": true` in `tsconfig.base.json` and run `pnpm typecheck`. The same Effect rules now report as TypeScript diagnostics, which is also what your editor shows.

Leave `"diagnostics": true` set for the next step.

### Step 6: One engine, many outputs

Run the diagnostics CLI on the file in three formats:

```bash
pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PresenterTokens.ts --format pretty
pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PresenterTokens.ts --format json
pnpm exec effect-tsgo diagnostics --file $PWD/apps/workshop/src/server/PresenterTokens.ts --format github-actions
```

`pretty` is for humans, `json` gives agents and tools the rule name and exact span, and `github-actions` becomes inline annotations on a pull request.

### Step 7 (optional): Hand it to your agent

Ask your coding agent to `Run pnpm check and fix what it reports.` and watch it work through the diagnostics until the checks pass.

## Clean up

Revert your config edits and any agent fixes, then go back to the main line before Exercise 1:

```bash
git checkout .
git switch main
```

## Questions to take into Lecture 2

1. Which of the five bugs would you have caught in code review? Which would an agent have caught without the lint rules?
2. Which rules in your own codebase live only as prose in a markdown file? Could any of them move into a type or a lint rule?
