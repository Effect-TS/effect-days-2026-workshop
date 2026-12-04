```yaml
clicks: 2
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# How a span finds its parent

<FiberParentLanes :step="$clicks" />

<!--
- The current span lives in the fiber's Context under Tracer.ParentSpan
  - Nobody passes a span as an argument
  - Effect.fn puts its span in Context for its body, and every span made inside picks it up as its parent
- Forks copy the parent fiber's Context, so spans follow concurrency
  - One fiber here: run calls closePoll and deliver, deliver makes the POST, each nested under the span around it
  - Works across Effect.forkChild, Effect.all with concurrency, and the Durable Object's waitUntil on the next slide
  - A fiber's spans hang off whatever span was current in the fiber that forked it
- Why Lecture 2's layer constructor matters
  - make resolved WorkshopRoom and ResultsSink once at layer build time, but their methods run in the caller's fiber
  - Spans nest by who called, not by where the service was built
- [click] Common refactor that breaks it: moving delivery to a Queue worker
  - Delivery can be slow, so the sink stops doing it inline
  - A worker fiber is forked once with Effect.forkScoped when the sink's layer builds at startup, long before any poll runs
  - It loops forever taking jobs off the Queue and delivering them; the poll's fiber just offers results onto the Queue and moves on
- The trace stops at the queue boundary
  - The Queue carries the value, not the fiber's Context
  - The worker forked from the startup fiber, not from run, so its Context has no span (the red "no span in its Context")
  - Every ResultsSink.deliver starts a new root trace with nothing tying it to run; you're stuck matching timestamps by hand
  - Worse if the layer was built inside a request: every delivery hangs off that first request forever
  - Same trap for PubSub or any boot-time worker fiber, and no type checker or lint rule catches a missing span
- [click] The fix: carry the span in the message
  - Poll's fiber reads Effect.currentSpan when offering and puts it next to the value on the job
  - Worker takes both out and wraps deliver in Effect.withParentSpan with that span
  - Worker's Context still has no span, but that call rejoins run's trace on a different fiber
- Real example in this app: LiveUpdates
  - Captures Effect.option(Effect.currentSpan) when recording a change (option because there may be no span) and stores it with the change
  - The flush picks those spans up later, linking to them instead of parenting on them (covered on the next slide)

→ Here we cut the thread by accident. Sometimes we want to cut it on purpose.
-->
