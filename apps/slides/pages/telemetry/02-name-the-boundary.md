```yaml
clicks: 4
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# Adding spans with Effect.fn and withSpan

<BoundarySourceToSpan :step="$clicks" />

<!--
- Two APIs make spans: Effect.fn for functions, Effect.withSpan for any effect
  - Code on the left, traces from the last slide on the right
- [click] PollTimer.run uses Effect.fn for the trace root
  - Takes a name and a generator function
  - Every call to the returned function runs in a span with that name
- [click] Service calls nest automatically under their caller
  - WorkshopRoom methods activatePoll, closePoll and getResults use Effect.fn, so they nest under PollTimer.run
  - ResultsSink.deliver is one Effect.fn producing two spans because the retry calls it again
- The two "no span" lines use Effect.fnUntraced
  - Same generator syntax and function, no span
  - Time counts towards the caller's span, and annotations land there too
  - loadPoll calls annotateCurrentSpan to put the Poll's id, kind and status on activatePoll
- [click] Effect.withSpan wraps any effect, not just a function
  - Real code from Auth.ts: authenticate pipes an identity check through Effect.withSpan, named after the gate with the gate as an attribute
  - Pipe form shown; data-first form is Effect.withSpan(effect, name, options)
  - Not in the Timed Poll trace; it lives in an HTTP request trace
  - Facilitator listing presentations makes server span GET /api/facilitator/presentations, with Auth.facilitator nested under it and workshop.auth.gate set to "facilitator"
  - Use it when naming something that isn't a function call: part of a pipeline, or a plain effect value like WorkshopRoom.listParticipants
  - Options also accept root and links to other spans, covered on slides 4 and 6
- [click] Effect.fn also records its call site
  - In this Effect version it isn't a span attribute; it goes into the error's stack
  - The OTLP exporter writes that stack to a failed span's exception.stacktrace
  - When deliver fails, the stack names both the call site, PollTimer.ts line 41, and the definition line
- Tie back to Lecture 1: enforce Effect.fn with a lint rule
  - "Every service method is an Effect.fn" is a convention lint can hold, so the agent never has to remember it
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
- Same Timed Poll run as a waterfall: minimal trace has 6 spans
  - Service methods use Effect.fn; every helper uses Effect.fnUntraced
  - The 6 spans: PollTimer.run, the three room methods, the sleep in the middle, and the failed deliver plus its retry
  - Shows the shape of the run, not what each step did; if closePoll were slow, you'd know nothing more
- [click] Detailed view: 33 spans, helpers promoted to Effect.fn
  - Adds the transaction, loadPoll, repository calls and live-update hook under the original 6 spans
  - Often the level you want: still see the three steps, plus which Polls it read, the status change and the recorded change
  - Where you read when something is slow or wrong
- [click] Everything view: 67 spans for the same run
  - Some come for free: the SQL client makes a sqlite span for every transaction and statement
  - The rest would be manual: every Telemetry.count, decoding each row, tiny pure helpers like pollRef and toPoll
  - Every span is true and a few might matter someday, but the three steps you'd name are lost and you can't read the tree at a glance
- Choose the granularity; Effect.fnUntraced is the dial
  - The point isn't to trace less; more detail helps until the steps you'd name drown in it
  - fnUntraced keeps the same code and generator with no span; helper time and annotations roll up to the caller
- Where this app draws the line: near minimal
  - Service methods use Effect.fn; repository and other helpers use fnUntraced
  - SQL client spans still show up under the method that ran them; fnUntraced hides the helper, not its SQL
  - No single right answer: trace what you'd want to see when it breaks

→ No span was passed as an argument anywhere here. So how does each one find its parent?
-->
