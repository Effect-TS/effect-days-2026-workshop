<script setup lang="ts">
// The Timed Poll as a sequence diagram. WorkshopObject (the Durable Object that hosts
// WorkshopRoom) starts the run; PollTimer and ResultsSink are the services Exercise 1
// adds, drawn dashed; Clock is Effect's own service, the one TestClock replaces. The
// long gap after the sleep shows where the time goes. ResultsSink sits outside the app.
import type { Call, Lane } from "./sequence"
import SequenceDiagram from "./SequenceDiagram.vue"

defineProps<{ step: number }>()

const lanes: ReadonlyArray<Lane> = [
  {
    name: "WorkshopObject",
    sub: "Durable Object",
    x: 100,
    color: "var(--muted)"
  },
  { name: "PollTimer", sub: "new", x: 330, color: "var(--brand)", isNew: true },
  { name: "WorkshopRoom", sub: "WorkshopRoom.ts", x: 560, color: "#60a5fa" },
  { name: "Clock", sub: "effect", x: 780, color: "#fbbf24" },
  { name: "ResultsSink", sub: "new", x: 1020, color: "#f472b6", isNew: true }
]

const calls: ReadonlyArray<Call> = [
  {
    at: 0,
    from: 100,
    to: 330,
    y: 122,
    label: "run(pollId, \"60 seconds\")",
    color: "var(--muted)"
  },
  {
    at: 1,
    from: 330,
    to: 560,
    y: 162,
    label: "activatePoll",
    color: "#60a5fa"
  },
  {
    at: 2,
    from: 330,
    to: 780,
    y: 202,
    label: "sleep(\"60 seconds\")",
    color: "#fbbf24"
  },
  { at: 3, from: 330, to: 560, y: 296, label: "closePoll", color: "#60a5fa" },
  { at: 3, from: 330, to: 560, y: 330, label: "getResults", color: "#60a5fa" },
  {
    at: 4,
    from: 330,
    to: 1020,
    y: 370,
    label: "deliver(snapshot)",
    color: "#f472b6"
  },
  {
    at: 5,
    from: 330,
    to: 100,
    y: 412,
    label: "ResultsSnapshot",
    color: "var(--brand)",
    back: true
  }
]
</script>

<template>
  <SequenceDiagram
    :step="step"
    :lanes="lanes"
    :calls="calls"
    :waits="[{ at: 2, x: 780, y: 202, height: 74, label: '60s pass' }]"
    :outside="{ from: 900, to: 1136, label: 'outside the app' }"
  />
</template>
