```yaml
clicks: 2
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# How a span finds its parent

<FiberParentLanes :step="$clicks" />

<!--
- Nobody passes a span as an argument. The current span lives in the fiber's Context, under Tracer.ParentSpan. Effect.fn puts its span there for its body, and every span made inside picks it up as its parent.
- Here it's all one fiber: run calls closePoll and deliver, deliver makes the POST, and each span's parent is the span around it. A fork copies the parent fiber's Context into the child, so the thread follows forks too: Effect.forkChild, Effect.all with concurrency, the Durable Object's waitUntil on the next slide. A fiber's spans hang off whatever was current in the fiber that forked it.
- This is why Lecture 2's layer constructor matters. make resolved WorkshopRoom and ResultsSink once, when the layer was built, but their methods run in the caller's fiber. Spans nest by who called, not by where the service was built.
- [click] Now a change people really make. Delivery can be slow, so the sink stops doing it inline. Look at what appears: a second fiber, the worker. It was forked once, with Effect.forkScoped, when the sink's layer was built at startup, long before any poll ran. It loops forever: take a job off the queue, deliver it. The poll's fiber now just offers the results onto the Queue and moves on.
- Follow the thread. It runs from run down to the offer, and stops at the queue. The queue carries the value, not the fiber's Context. The worker is a fork too, but a fork of the fiber that built the layer, not of run. It inherited that fiber's Context, and at startup there's no span in it: that's the red "no span in its Context".
- So every ResultsSink.deliver is the root of a new trace: a separate trace with no parent, and nothing ties it to the run that caused it. You'd be matching timestamps by hand.
- (If the layer happens to be built inside a request, it's worse: every delivery hangs off that first request, forever.)
- The same goes for a PubSub, or any fiber started at boot that you hand work to. And it compiles fine: no type checker or lint rule sees a span go missing.
- [click] The fix: carry the span in the message. On the poll's fiber, read Effect.currentSpan when you offer and put it next to the value: the job in the queue now has the span on it. On the worker, take both out and wrap deliver in Effect.withParentSpan with that span. The worker's Context still has no span, but that one call now does, so deliver is back in run's trace, on a different fiber.
- The app does this for real in LiveUpdates. When a change is recorded it captures Effect.option(Effect.currentSpan), the option because there may be no span, and stores it with the change. The flush picks those spans up later.
- But the flush doesn't make them its parent. It links to them. Which one to use on the other side is the next slide.

→ Here we cut the thread by accident. Sometimes we want to cut it on purpose.
-->
