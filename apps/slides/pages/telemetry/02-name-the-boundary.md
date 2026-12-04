```yaml
clicks: 4
class: code
```

<div class="eyebrow">Hierarchy by default</div>

# Adding spans with Effect.fn and withSpan

<BoundarySourceToSpan :step="$clicks" />

<!--
- Here's where the spans from the last slide come from. Code on the left, the traces on the right. Two APIs make spans: Effect.fn for functions, Effect.withSpan for any effect.
- [click] PollTimer.run. Effect.fn takes a name and a generator function, and every call of the function it returns runs in a span with that name. That's the root of the trace.
- [click] WorkshopRoom names its methods the same way, so activatePoll, closePoll and getResults each make a span, and they nest under PollTimer.run because that's who called them. ResultsSink.deliver is one Effect.fn and two spans: the retry calls it again, and each call is a span.
- The two lines marked "no span" are Effect.fnUntraced: same generator syntax, same function, no span. Their time counts towards whichever span called them, and anything they annotate lands on that span. loadPoll's annotateCurrentSpan puts the Poll's id, kind and status on activatePoll.
- [click] Effect.withSpan wraps any effect, not just a function. This one is real, from Auth.ts: authenticate pipes an identity check through Effect.withSpan, named after the gate, with the gate as an attribute. It's the pipe form; there's also a data-first form, Effect.withSpan(effect, name, options).
- That span isn't in the Timed Poll's trace. It's in the trace of an HTTP request: a Facilitator listing their presentations makes the server span GET /api/facilitator/presentations, and the auth check nests under it as Auth.facilitator, with workshop.auth.gate set to "facilitator".
- Use withSpan when what you want to name isn't a function call: part of a pipeline, a value like a service's list effect. WorkshopRoom.listParticipants is a plain effect with withSpan on it, for the same reason.
- The options take attributes, and more: whether the span is a root, links to other spans. Those come back on slides 4 and 6.
- [click] Effect.fn also records its call site. In this Effect version that isn't a span attribute. It goes into the error's stack, which the OTLP exporter writes to a failed span's exception.stacktrace. So when deliver fails, the stack names the line that called it, PollTimer.ts line 41, and the line that defined it.
- Tie back to the first lecture: "every service method is an Effect.fn" is a convention a lint rule can hold, so the agent never has to remember it.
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
- Same Timed Poll run as the last slide, drawn as a waterfall now. This is the minimal trace: the service methods are Effect.fn, every helper is Effect.fnUntraced. Six spans. PollTimer.run, the three room methods, the sleep in the middle, and the deliver that failed and its retry.
- That's enough to see the shape of the run, but not what each step did. If closePoll were slow, you'd know it was slow and nothing more.
- [click] Detailed. Make the helpers Effect.fn too: the transaction, loadPoll, the repository calls, the live-update hook. 33 spans. Nothing else changed; the six spans from before are all still there, with their work nested under them.
- This is often the level you want. You can still see the three steps, and under each one exactly what it did: which Polls it read, the status change, the change it recorded. When something's slow or wrong, this is where you read.
- [click] Everything. Now trace everything else you could. Some of it the app gets for free: the SQL client makes a span for every transaction and every statement, named sqlite. The rest we'd have to add: every Telemetry.count, decoding each row, tiny pure helpers like pollRef and toPoll. 67 spans for the same run.
- Each one is true, and a few might matter some day. But the three steps you'd name are lost in it, and you can't read the tree at a glance any more.
- So the point isn't to trace less. It's to choose the granularity. More detail helps until the steps you'd name drown in it. Where that line falls is your call, and Effect.fnUntraced is the dial: same code, same generator, no span. The helper's time counts towards its caller, and what it annotates lands on the caller's span.
- In this app the line sits near minimal: service methods are Effect.fn, repository and other helpers are fnUntraced. The SQL client's spans still show up under the method that ran them. fnUntraced keeps a helper out of the trace, not its SQL.
- There's no single right answer. Trace what you'd want to see when it breaks.

→ No span was passed as an argument anywhere here. So how does each one find its parent?
-->
