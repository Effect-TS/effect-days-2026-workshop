```yaml
clicks: 4
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# Adding spans with Effect.fn and withSpan

<BoundarySourceToSpan :step="$clicks" />

<!--
- Two APIs create spans: `Effect.fn` for functions and `Effect.withSpan` for any effect.
  - Left side is real code trimmed from `PollTimer.ts`, `WorkshopRoom.ts`, `ResultsSink.ts`, and `Auth.ts`, with real line numbers in the gutter.
  - Right side holds the Timed Poll trace we just saw, a failed span's stack card, and a Facilitator HTTP request trace.
- [click] `PollTimer.run` lights up on line 30 of `PollTimer.ts` and connects to the root span on the right.
  - Pass a span name and a generator to `Effect.fn("PollTimer.run")`.
  - Every call to `run` opens a span with that name and closes it when the effect finishes.
- [click] `WorkshopRoom` and `ResultsSink` methods light up and nest under `PollTimer.run`, while `loadPoll` and `recordTransition` dim with `no span` badges.
  - `WorkshopRoom.activatePoll`, `WorkshopRoom.closePoll`, and `WorkshopRoom.getResults` each use `Effect.fn`, so they nest under their caller with no extra plumbing.
  - `ResultsSink.deliver` is one `Effect.fn` on line 33 of `ResultsSink.ts` that draws two spans on the right: the failed red attempt and the pink `retry 1`, because `Effect.retry` calls it again.
  - `loadPoll` and `recordTransition` use `Effect.fnUntraced`, keeping the same generator syntax without making a span. Their time counts toward the caller's span, and `Effect.annotateCurrentSpan` inside `loadPoll` puts `workshop.poll.id`, `workshop.presentation.id`, `workshop.poll.kind`, and `workshop.poll.status` onto `activatePoll` and `closePoll`.
- [click] `Auth.ts` lines 58 and 59 light up and reveal the bottom-right Facilitator request trace with its purple attribute pill.
  - Use `Effect.withSpan` when naming something other than a function call, such as a pipeline step or a plain `Effect` value like `WorkshopRoom.listParticipants` in `apps/workshop/src/server/WorkshopRoom.ts`.
  - Real code from `apps/workshop/src/server/Auth.ts`: `authenticate` pipes the identity check into `Effect.withSpan` named ``Auth.${gate}`` with `workshop.auth.gate` set to `"facilitator"`.
  - This trace belongs to an HTTP request, not the Timed Poll. Listing Presentations creates server span `GET /api/facilitator/presentations` with `Auth.facilitator` nested under it.
  - Pipe form is on screen; data-first form is `Effect.withSpan(effect, name, options)`. Options also accept `root` and `links`, coming up in two slides.
- [click] The `exception.stacktrace` card lights up and draws a dashed amber line from `PollTimer.ts:41` back to `sink.deliver(snapshot)`.
  - `Effect.fn` records two frames: the call site at `PollTimer.ts:41` and the definition at `ResultsSink.ts:33`.
  - In this Effect version, that call site is not a span attribute. Effect puts it on the error's stack, and `OtlpTracer` writes that stack to `exception.stacktrace` on the failed span's exception event.
  - If asked how to skip stack capture on a hot path: pass `{ captureStackTrace: false }` to `Effect.fn`, or use `Effect.fnUntraced`.
- Tie back to Lecture 1: lint enforces `Effect.fn` so the agent never has to remember it.
  - `.oxlintrc.json` enables `effecttsgo/effect-fn-opportunity` from the strict preset, and `tsconfig.base.json` sets `"effectFn": ["inferred-span", "untraced"]`.
  - When an agent writes a plain function wrapping `Effect.gen`, lint flags it and offers `Effect.fn` with an inferred span name or `Effect.fnUntraced`.

→ If every `Effect.fn` creates a span, how many spans should one run have?
-->

---

```yaml
clicks: 2
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# Choosing what gets a span

<BoundaryNoiseToggle :step="$clicks" />

<!--
- Same Timed Poll run in `minimal` view: `6 spans`.
  - Service methods use `Effect.fn` and every helper uses `Effect.fnUntraced`.
  - The six spans are `PollTimer.run`, `WorkshopRoom.activatePoll`, `WorkshopRoom.closePoll`, `WorkshopRoom.getResults`, the failed `ResultsSink.deliver`, and its `retry 1`. `Effect.sleep` sits in the middle with no span.
  - Shows the shape of the run, not what happened inside each step. If `closePoll` were slow, you would still have to dig deeper.
- [click] Toggle switches to `detailed`, rows shrink, and the counter jumps to `33 spans`.
  - Promotes internal helpers to `Effect.fn`: `RoomChanges.transaction`, `WorkshopRoom.loadPoll`, `Polls.*` repository calls, `RoomChanges.record`, `LiveUpdates.record`, `WorkshopRoom.recordTransition`, and `Responses.optionCounts`.
  - Often the level you want when debugging: you still see the main steps, plus which queries and hooks ran inside each one.
- [click] Toggle switches to `everything`, rows collapse to thin bars, and the counter hits `67 spans`.
  - Adds `sql.transaction` and a `sqlite` span per statement, which the SQL client emits for free, plus manual spans on `Telemetry.count`, `PollRow.decode`, `Schema.decode`, and small pure helpers like `WorkshopRoom.pollRef`, `Polls.toPoll`, and `ResultsSnapshot.make`.
  - Every span is accurate, yet the rows shrink so far that the steps you care about drown in texture.
- Use `Effect.fnUntraced` as a granularity dial, not a rule to trace less.
  - More detail helps until it buries the steps you would name out loud.
  - `Effect.fnUntraced` keeps the generator syntax without adding a span; helper time and annotations roll up to the caller.
- Where this app draws the line: near `minimal`.
  - Service methods use `Effect.fn`; repositories and internal helpers use `Effect.fnUntraced`.
  - SQL client spans, `sql.transaction` and `sqlite`, still appear under whichever method ran them. `Effect.fnUntraced` hides the helper wrapper, not the SQL underneath.
  - No single right answer: trace the boundaries you want to see when something breaks.

→ None of these functions took a span as an argument. How does each span find its parent?
-->
