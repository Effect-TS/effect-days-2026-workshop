<script setup lang="ts">
// How a Poll opens and closes today: a Facilitator's browser calls the Api in the
// Worker, which forwards over RPC to the WorkshopObject Durable Object, which calls
// WorkshopRoom. Click 1 is the wait, which nothing in the app tracks; click 2 is a
// person remembering to close the Poll, down the same path.
import type { Call, Lane, Note } from "./sequence"
import SequenceDiagram from "./SequenceDiagram.vue"

defineProps<{ step: number }>()

const lanes: ReadonlyArray<Lane> = [
  { name: "Api", sub: "Api.ts · Worker", x: 380, color: "var(--muted)" },
  {
    name: "WorkshopObject",
    sub: "Durable Object",
    x: 660,
    color: "var(--muted)"
  },
  { name: "WorkshopRoom", sub: "WorkshopRoom.ts", x: 940, color: "#60a5fa" }
]

const calls: ReadonlyArray<Call> = [
  {
    at: 0,
    from: 100,
    to: 380,
    y: 122,
    label: "POST /polls/7/activate",
    color: "var(--fg-2)"
  },
  {
    at: 0,
    from: 380,
    to: 660,
    y: 162,
    label: "activatePoll · RPC",
    color: "var(--muted)"
  },
  {
    at: 0,
    from: 660,
    to: 940,
    y: 202,
    label: "activatePoll",
    color: "#60a5fa"
  },
  {
    at: 2,
    from: 100,
    to: 380,
    y: 332,
    label: "POST /polls/7/close",
    color: "var(--fg-2)"
  },
  {
    at: 2,
    from: 380,
    to: 660,
    y: 372,
    label: "closePoll · RPC",
    color: "var(--muted)"
  },
  { at: 2, from: 660, to: 940, y: 412, label: "closePoll", color: "#60a5fa" }
]

const notes: ReadonlyArray<Note> = [
  { at: 1, x: 400, y: 252, text: "…the room votes." },
  { at: 1, x: 400, y: 276, text: "Nothing here is waiting." },
  { at: 1, x: 400, y: 300, text: "Someone has to close it." }
]
</script>

<template>
  <SequenceDiagram
    :step="step"
    :lanes="lanes"
    :calls="calls"
    :notes="notes"
    :outside="{ from: 0, to: 240, label: 'a Facilitator\'s browser' }"
  />
</template>
