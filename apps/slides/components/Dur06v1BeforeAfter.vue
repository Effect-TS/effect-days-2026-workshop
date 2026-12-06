<script setup lang="ts">
// Before and after. Left: PollTimer.run from the Exercise 1 solution, trimmed. Right: the
// same run as the body of the TimedPoll workflow. Click 1 spreads the v1 lines out so each
// one sits beside its rewrite, marks the four lines that touch the world, and draws an
// activity box around each of their rewrites; the control flow (the sleep, the retry
// policy, the return) stays outside the boxes. Click 2 marks ClosePoll: only finished
// activities are recorded, so one cut off mid-run runs again on replay. The code is
// wrapped short so it can be set at 14px.
// Every position is fixed, so the boxes and arrows are drawn without measuring the DOM.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 1136
const LEFT_W = 470
const RIGHT_X = 510
const RIGHT_W = W - RIGHT_X
const LINE = 23
const CODE_TOP = 46
const BOX_PAD = 3
const BOX_GAP = 3
const PANEL_H = 500
const H = PANEL_H

// Right side: the workflow body. A string is a body line; an object is an activity box.
type Box = {
  readonly name: string
  readonly lines: ReadonlyArray<string>
  readonly rerun?: boolean
}
const body: ReadonlyArray<string | Box> = [
  "TimedPoll.toLayer(Effect.fnUntraced(function*({ pollId, duration }) {",
  {
    name: "ActivatePoll",
    lines: [
      "  yield* Activity.make({ name: \"ActivatePoll\",",
      "    error: PollNotFound,",
      "    execute: Effect.asVoid(room.activatePoll(pollId)) })"
    ]
  },
  "  yield* DurableClock.sleep({ name: \"TimeLimit\", duration })",
  {
    name: "ClosePoll",
    rerun: true,
    lines: [
      "  yield* Activity.make({ name: \"ClosePoll\",",
      "    error: PollNotFound,",
      "    execute: Effect.asVoid(room.closePoll(pollId)) })"
    ]
  },
  {
    name: "SnapshotResults",
    lines: [
      "  const snapshot = yield* Activity.make({",
      "    name: \"SnapshotResults\", success: ResultsSnapshot,",
      "    error: PollNotFound, execute: room.getResults(pollId) })"
    ]
  },
  {
    name: "DeliverResults",
    lines: [
      "  yield* Activity.make({ name: \"DeliverResults\",",
      "    error: ResultsDeliveryFailed,",
      "    execute: sink.deliver(snapshot) })"
    ]
  },
  "    .pipe(Activity.retry({ schedule, times: 3 }))",
  "  return snapshot",
  "}))"
]

type RLine = {
  readonly text: string
  readonly y: number
  readonly boxed: boolean
}
type RBox = {
  readonly name: string
  readonly top: number
  readonly height: number
  readonly rerun: boolean
}
const rightLines: Array<RLine> = []
const boxes: Array<RBox> = []
// Where each body item's centre sits, in the order of `body`.
const anchors: Array<number> = []
{
  let y = CODE_TOP
  for (const item of body) {
    if (typeof item === "string") {
      rightLines.push({ text: item, y, boxed: false })
      anchors.push(y + LINE / 2)
      y += LINE
    } else {
      y += BOX_GAP
      const top = y
      y += BOX_PAD
      for (const text of item.lines) {
        rightLines.push({ text, y, boxed: true })
        y += LINE
      }
      y += BOX_PAD
      boxes.push({
        name: item.name,
        top,
        height: y - top,
        rerun: item.rerun ?? false
      })
      anchors.push(top + (y - top) / 2)
      y += BOX_GAP
    }
  }
}

// Left side: v1. `to` is the body item each line sits beside after click 1.
const v1: ReadonlyArray<
  { readonly text: string; readonly to: number; readonly touches?: boolean }
> = [
  {
    text: "Effect.fn(function*({ pollId, duration }) {",
    to: 0
  },
  { text: "  yield* room.activatePoll(pollId)", to: 1, touches: true },
  { text: "  yield* Effect.sleep(duration)", to: 2 },
  { text: "  yield* room.closePoll(pollId)", to: 3, touches: true },
  {
    text: "  const snapshot = yield* room.getResults(pollId)",
    to: 4,
    touches: true
  },
  { text: "  yield* sink.deliver(snapshot)", to: 5, touches: true },
  { text: "    .pipe(Effect.retry({ schedule, times: 3 }))", to: 6 },
  { text: "  return snapshot", to: 7 },
  { text: "})", to: 8 }
]
const leftTop = (i: number, spread: boolean) =>
  spread ? anchors[v1[i]!.to]! - LINE / 2 : CODE_TOP + i * LINE

// Arrows from each world-touching v1 line to its activity box.
const BOX_X = RIGHT_X + 14
const arrows = v1.flatMap((line, i) =>
  line.touches
    ? [{ key: i, y: anchors[line.to]!, rerun: line.to === 3 }]
    : []
)

// A small TypeScript tokenizer, enough for the lines above: each token gets the colour
// Shiki's vitesse-dark theme gives it in the deck's code blocks.
type Tok = { readonly t: string; readonly c?: string }
const STORAGE = new Set(["const", "function"])
const KEYWORD = new Set(["yield", "return"])
const TOKEN = /(\s+)|("[^"]*")|([A-Za-z_$][\w$]*)|(\d+)|([^\s\w$])/g
function tokens(text: string): ReadonlyArray<Tok> {
  const out: Array<Tok> = []
  for (const m of text.matchAll(TOKEN)) {
    const [t, space, str, id, num] = m
    const i = m.index!
    const next = text.slice(i + t.length).trimStart()[0]
    const prev = text.slice(0, i).trimEnd().slice(-1)
    out.push(
      space ?
        { t }
        : str ?
        { t, c: "str" }
        : num ?
        { t, c: "num" }
        : id
        ? {
          t,
          c: STORAGE.has(t) ?
            "sto"
            : KEYWORD.has(t) ?
            "kw"
            : next === "(" ?
            "fn"
            : next === ":" ?
            "prop"
            : prev === "." ?
            "prop"
            : /^[A-Z]/.test(t) && next !== "." ?
            "type"
            : "var"
        }
        : t === "*" && out.at(-1)?.c && ["sto", "kw"].includes(out.at(-1)!.c!)
        ? { t, c: out.at(-1)!.c! }
        : { t, c: "punct" }
    )
  }
  return out
}

const spread = computed(() => props.step >= 1)
</script>

<template>
  <div
    class="d6"
    :class="{ still: !live, s1: step >= 1, s2: step >= 2 }"
    :style="{ width: `${W}px`, height: `${H}px` }"
  >
    <div
      class="d6-panel"
      :style="{ left: '0px', width: `${LEFT_W}px`, height: `${PANEL_H}px` }"
    >
      <div class="d6-head mono">
        <span>v1 · PollTimer.ts</span>
        <span class="d6-legend d6-legend-touch">
          <i class="d6-dot"></i>touches the world
        </span>
      </div>
      <div
        v-for="(line, i) in v1"
        :key="i"
        class="d6-line mono"
        :class="{ touches: line.touches }"
        :style="{
          top: `${leftTop(i, spread)}px`
        }"
      >
        <span class="d6-gutter"><i class="d6-dot"></i></span>
        <span class="d6-src"><span
            v-for="(tok, n) in tokens(line.text)"
            :key="n"
            :class="tok.c && `t-${tok.c}`"
          >{{ tok.t }}</span></span>
      </div>
    </div>

    <svg
      class="d6-arrows"
      :width="W"
      :height="PANEL_H"
      :viewBox="`0 0 ${W} ${PANEL_H}`"
      aria-hidden="true"
    >
      <path
        v-for="a in arrows"
        :key="a.key"
        class="d6-arrow"
        :class="{ rerun: a.rerun }"
        :d="`M ${LEFT_W + 8} ${a.y} H ${BOX_X - 8}`"
        pathLength="1"
      />
      <path
        v-for="a in arrows"
        :key="`h${a.key}`"
        class="d6-arrowhead"
        :class="{ rerun: a.rerun }"
        :d="`M ${BOX_X - 9} ${a.y - 4.5} L ${BOX_X - 1} ${a.y} L ${BOX_X - 9} ${
          a.y + 4.5
        } z`"
      />
    </svg>

    <div
      class="d6-panel d6-right"
      :style="{
        left: `${RIGHT_X}px`,
        width: `${RIGHT_W}px`,
        height: `${PANEL_H}px`
      }"
    >
      <div class="d6-head mono">
        <span>workflow · TimedPoll.ts</span>
        <span class="d6-legend d6-legend-box">
          <i class="d6-swatch"></i>Activity: recorded when it finishes
        </span>
      </div>
      <div
        v-for="box in boxes"
        :key="box.name"
        class="d6-box"
        :class="{ rerun: box.rerun }"
        :style="{ top: `${box.top}px`, height: `${box.height}px` }"
      >
        <span v-if="box.rerun" class="d6-chip mono">may run twice</span>
      </div>
      <div
        v-for="(line, i) in rightLines"
        :key="i"
        class="d6-line d6-rline mono"
        :class="{ boxed: line.boxed }"
        :style="{ top: `${line.y}px` }"
      >
        <span class="d6-src"><span
            v-for="(tok, n) in tokens(line.text)"
            :key="n"
            :class="tok.c && `t-${tok.c}`"
          >{{ tok.t }}</span></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.d6 {
  position: relative;
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
  --warn: #fbbf24;
}
.d6.still * {
  transition: none !important;
}
.d6-panel {
  position: absolute;
  top: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.d6-head {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--subtle);
  border-bottom: 1px solid var(--border);
}
.d6-legend {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  letter-spacing: 0.02em;
  text-transform: none;
  color: var(--muted);
  opacity: 0;
  transition: opacity 0.4s ease 0.3s;
}
.s1 .d6-legend {
  opacity: 1;
}
.d6-swatch {
  width: 14px;
  height: 10px;
  border: 1px solid color-mix(in srgb, var(--brand) 50%, transparent);
  border-radius: 3px;
  background: color-mix(in srgb, var(--brand) 8%, transparent);
}
.d6-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand);
}

.d6-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 23px;
  display: flex;
  align-items: center;
  white-space: pre;
  font-size: 14px;
  letter-spacing: 0;
  transition: top 0.7s var(--ease);
}
.d6-gutter {
  flex-shrink: 0;
  width: 22px;
  display: flex;
  justify-content: center;
}
.d6-gutter .d6-dot {
  opacity: 0;
  transition: opacity 0.4s ease 0.5s;
}
.s1 .d6-line.touches .d6-dot {
  opacity: 1;
}
.d6-rline {
  padding-left: 14px;
}
.d6-src {
  color: var(--fg-2);
}
.d6-right .d6-line {
  opacity: 0;
  transition: opacity 0.5s ease 0.35s;
}
.s1 .d6-right .d6-line {
  opacity: 1;
}

.d6-box {
  position: absolute;
  left: 14px;
  right: 10px;
  border: 1px solid color-mix(in srgb, var(--brand) 35%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--brand) 5%, transparent);
  opacity: 0;
  transition:
    opacity 0.5s ease 0.5s,
    border-color 0.4s ease,
    background 0.4s ease;
}
.s1 .d6-box {
  opacity: 1;
}
.s2 .d6-box.rerun {
  border-color: color-mix(in srgb, var(--warn) 45%, transparent);
  background: color-mix(in srgb, var(--warn) 6%, transparent);
}
.d6-chip {
  position: absolute;
  right: 8px;
  bottom: 6px;
  padding: 0 8px;
  font-size: 11px;
  line-height: 18px;
  color: var(--warn);
  border: 1px solid color-mix(in srgb, var(--warn) 55%, transparent);
  border-radius: 999px;
  background: var(--bg);
  opacity: 0;
  transition: opacity 0.4s ease 0.2s;
}
.s2 .d6-chip {
  opacity: 1;
}

.d6-arrows {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
  pointer-events: none;
}
.d6-arrow {
  fill: none;
  stroke: color-mix(in srgb, var(--brand) 60%, transparent);
  stroke-width: 1.25;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.5s var(--ease) 0.7s, stroke 0.4s ease;
}
.s1 .d6-arrow {
  stroke-dashoffset: 0;
}
.s2 .d6-arrow.rerun {
  stroke: var(--warn);
}
.d6-arrowhead {
  fill: var(--brand);
  opacity: 0;
  transition: opacity 0.2s ease 1.1s, fill 0.4s ease;
}
.s1 .d6-arrowhead {
  opacity: 1;
}
.s2 .d6-arrowhead.rerun {
  fill: var(--warn);
}

/* vitesse-dark, the theme of the deck's Shiki code blocks */
.t-sto {
  color: #cb7676;
}
.t-kw {
  color: #4d9375;
}
.t-str {
  color: #c98a7d;
}
.t-num {
  color: #4c9a91;
}
.t-fn {
  color: #80a665;
}
.t-var {
  color: #bd976a;
}
.t-prop {
  color: #b8a965;
}
.t-type {
  color: #5da994;
}
.t-punct {
  color: #858585;
}
</style>
