# Internal notes

These are the planning notes written while the workshop was being built. Participants don't need them. They stay in the repo because they record why the exercises and slides are built the way they are, which helps a presenter answer questions and helps a maintainer who has to change an exercise later.

Don't treat them as current. They were written before the slides and the exercise branches existed, and parts were never updated afterwards. Where a note disagrees with the deck in [apps/slides/](../../apps/slides/README.md) or with a handout in [workshops/afternoon/exercises/](../workshops/afternoon/README.md), the deck and the handout win.

## What's here

- [timed-poll.md](./timed-poll.md): The original specification for the Timed Poll, the service that runs through Exercises 1 to 4. Read "Why this service" for the reasoning behind the choice. The Exercise 1 section repeats the [Exercise 1 handout](../workshops/afternoon/exercises/1-timed-poll.md).
- [lectures/3-telemetry.md](./lectures/3-telemetry.md): The outline for Lecture 3, matching the built deck. "Decisions" records the spike that settled how the timer runs and how telemetry is exported.
- [lectures/4-durable-workflows.md](./lectures/4-durable-workflows.md): The outline for Lecture 4, matching the built deck. "The story in one pass" is a short way to rehearse the argument, and "Decisions" records how `TestClock` and trace replay behaved in a spike.
- [lectures/5-durable-runtime.md](./lectures/5-durable-runtime.md): The outline for Lecture 5. "Decisions" explains why Exercise 4 uses `ClusterWorkflowEngine` on `SingleRunner` and records a timed run of the exercise.
