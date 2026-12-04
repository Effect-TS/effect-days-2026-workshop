<script setup lang="ts">
// Slide 3: how a span finds its parent, drawn as fibers. Click 0: one fiber, and the
// current span's trace runs down every call as a coloured thread. Click 1: delivery
// moves to a second fiber, a worker forked when the sink's layer was built, which loops
// taking jobs off a queue. Only the value goes through the queue, the thread stops at
// it, and the worker's deliver starts a trace of its own. Click 2: the message carries
// the span, and the worker parents deliver on it with Effect.withParentSpan. Print
// shows the last frame.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"
import { serviceColors, threadColors } from "./fiberParent"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")
const s = computed(() => (live ? Math.min(props.step, 2) : 2))

const W = 1136
const H = 500
const CARD = { w: 256, h: 58 } as const
const PAD = 16 // inside a lane
const LANE_A = { one: W, two: 616 } as const
const LANE_B = { x: 760, w: W - 760 } as const
const ROW = 190 // the row of closePoll, the queue's ends and the worker's take
const DELIVER_Y = 330 // the worker's deliver
const WORKER_X = LANE_B.x + PAD + CARD.w / 2 // the worker's spans, left in their lane

type Pos = { readonly x: number; readonly y: number }
interface Card {
  readonly id: string
  readonly span: string
  readonly service: string
  readonly at: readonly [Pos, Pos] // one fiber, two fibers
  readonly sub: readonly [string, string, string]
}

const cards: ReadonlyArray<Card> = [
  {
    id: "run",
    span: "PollTimer.run",
    service: "PollTimer",
    at: [{ x: 568, y: 104 }, { x: 294, y: 74 }],
    sub: ["the poll's span", "the poll's span", "the poll's span"]
  },
  {
    id: "close",
    span: "WorkshopRoom.closePoll",
    service: "WorkshopRoom",
    at: [{ x: 398, y: ROW + 42 }, { x: PAD + CARD.w / 2, y: ROW }],
    sub: ["parent: run", "parent: run", "parent: run"]
  },
  {
    id: "deliver",
    span: "ResultsSink.deliver",
    service: "ResultsSink",
    at: [{ x: 738, y: ROW + 42 }, { x: WORKER_X, y: DELIVER_Y }],
    sub: ["parent: run", "parent: none", "parent: run"]
  },
  {
    id: "post",
    span: "POST",
    service: "HttpClient",
    at: [{ x: 738, y: ROW + 162 }, { x: WORKER_X, y: DELIVER_Y + 96 }],
    sub: ["parent: deliver", "parent: deliver", "parent: deliver"]
  }
]

const pos = (c: Card) => c.at[s.value === 0 ? 0 : 1]
const byId = (id: string) => cards.find((c) => c.id === id)!
const color = (id: string) =>
  s.value === 1 && (id === "deliver" || id === "post")
    ? threadColors.orphan
    : threadColors.trace

// A thread leaves the parent's bottom centre and enters the child's top centre.
const curve = (from: Pos, to: Pos) => {
  const y0 = from.y + CARD.h
  const mid = (to.y - y0) / 2
  return `M ${from.x} ${y0} C ${from.x} ${y0 + mid}, ${to.x} ${
    to.y - mid
  }, ${to.x} ${to.y}`
}
const threads = computed(() => {
  const run = pos(byId("run"))
  const deliver = pos(byId("deliver"))
  const list = [
    { id: "close", d: curve(run, pos(byId("close"))), c: color("close") },
    { id: "post", d: curve(deliver, pos(byId("post"))), c: color("post") }
  ]
  if (s.value === 0) {
    list.push({ id: "deliver", d: curve(run, deliver), c: color("deliver") })
  } else {
    list.push({ id: "offer", d: curve(run, OFFER), c: threadColors.trace })
  }
  return list
})

// The code each fiber runs, beside the queue.
const OFFER = { x: 444, y: ROW, w: 312 } as const
const TAKE = { x: LANE_B.x + LANE_B.w / 2, y: ROW, w: 344 } as const
const QUEUE = { x: 632, y: ROW + 9, w: 112, h: 40 } as const
const LAYER = { y: 74, h: 40 } as const

const k = (t: string) => `<span class="k">${t}</span>`
const f = (t: string) => `<span class="f">${t}</span>`
const sp = (t: string) => `<span class="sp">${t}</span>`
const offerCode = computed(() =>
  s.value < 2
    ? [
      `Queue.${f("offer")}(jobs, results)`,
      `<span class="c">// just the value</span>`
    ]
    : [
      `Queue.${f("offer")}(jobs, { results, ${sp("span")} })`,
      `${sp("span")} = ${k("yield*")} Effect.${f("currentSpan")}`
    ]
)
const takeCode = computed(() =>
  s.value < 2
    ? [`results = Queue.${f("take")}(jobs)`, `${f("deliver")}(results)`]
    : [
      `{ results, ${sp("span")} } = Queue.${f("take")}(jobs)`,
      `Effect.${f("withParentSpan")}(${f("deliver")}(results), ${sp("span")})`
    ]
)
</script>

<template>
  <div
    class="fl"
    :class="[`s${s}`, { still: !live }]"
    :style="{
      width: `${W}px`,
      height: `${H}px`,
      '--card-w': `${CARD.w}px`,
      '--card-h': `${CARD.h}px`,
      '--trace': threadColors.trace,
      '--orphan': threadColors.orphan
    }"
  >
    <!-- Lane A: the poll's fiber -->
    <div
      class="fl-lane a"
      :style="{ width: `${s === 0 ? LANE_A.one : LANE_A.two}px` }"
    >
      <div class="fl-head">
        <span class="fl-fiber">fiber #1</span>
        <span class="fl-ctx ok">span in its Context</span>
      </div>
      <div class="fl-origin">runs the Timed Poll</div>
    </div>

    <!-- Lane B: the worker, a second fiber that exists before any poll -->
    <div
      class="fl-lane b"
      :style="{ left: `${LANE_B.x}px`, width: `${LANE_B.w}px` }"
    >
      <div class="fl-head">
        <span class="fl-fiber">fiber #7 · worker</span>
        <span class="fl-ctx bad">no span in its Context</span>
      </div>
      <div class="fl-origin">loops: take a job, deliver it</div>
    </div>
    <div
      class="fl-layer"
      :style="{
        left: `${TAKE.x - TAKE.w / 2}px`,
        top: `${LAYER.y}px`,
        width: `${TAKE.w}px`,
        height: `${LAYER.h}px`
      }"
    >
      ResultsSink layer · built at startup
    </div>
    <div
      class="fl-fork"
      :style="{ left: `${TAKE.x + 12}px`, top: `${(LAYER.y + LAYER.h + ROW) / 2}px` }"
    >
      Effect.forkScoped
    </div>

    <svg class="fl-svg" :width="W" :height="H" aria-hidden="true">
      <defs>
        <marker
          id="fl-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerUnits="userSpaceOnUse"
          markerWidth="10"
          markerHeight="10"
          orient="auto-start-reverse"
        >
          <path class="fl-arrow-head" d="M 0 0 L 10 5 L 0 10 z" />
        </marker>
        <marker
          id="fl-arrow-fork"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerUnits="userSpaceOnUse"
          markerWidth="10"
          markerHeight="10"
          orient="auto-start-reverse"
        >
          <path class="fl-fork-head" d="M 0 0 L 10 5 L 0 10 z" />
        </marker>
      </defs>
      <path
        v-for="t in threads"
        :key="t.id"
        class="fl-thread"
        :d="t.d"
        :style="{ '--c': t.c }"
      />
      <!-- The value's way through the queue, and the worker's call -->
      <path
        class="fl-fork-line"
        :d="`M ${TAKE.x} ${LAYER.y + LAYER.h} V ${ROW - 4}`"
        marker-end="url(#fl-arrow-fork)"
      />
      <g class="fl-flow">
        <path
          :d="`M ${OFFER.x + OFFER.w / 2} ${QUEUE.y + QUEUE.h / 2} H ${QUEUE.x - 4}`"
          marker-end="url(#fl-arrow)"
        />
        <path
          :d="`M ${QUEUE.x + QUEUE.w} ${QUEUE.y + QUEUE.h / 2} H ${TAKE.x - TAKE.w / 2 - 4}`"
          marker-end="url(#fl-arrow)"
        />
        <path
          :d="`M ${WORKER_X} ${ROW + CARD.h} V ${DELIVER_Y - 10}`"
          marker-end="url(#fl-arrow)"
        />
      </g>
    </svg>

    <!-- The queue between the fibers -->
    <div
      class="fl-queue-label"
      :style="{ left: `${QUEUE.x + QUEUE.w / 2}px`, top: `${ROW - 18}px` }"
    >
      Queue
    </div>
    <div
      class="fl-queue"
      :style="{
        left: `${QUEUE.x}px`,
        top: `${QUEUE.y}px`,
        width: `${QUEUE.w}px`,
        height: `${QUEUE.h}px`
      }"
    >
      <i class="fl-slot"></i>
      <i class="fl-slot"></i>
      <i class="fl-slot"><b class="fl-job"><em></em></b></i>
    </div>
    <div
      class="fl-crossing"
      :style="{ left: `${QUEUE.x + QUEUE.w / 2}px`, top: `${QUEUE.y + QUEUE.h + 40}px` }"
    >
      <span class="fl-mark">{{ s === 2 ? "✓" : "✕" }}</span>
      {{ s === 2 ? "value + span" : "value only" }}
    </div>

    <!-- The code at each end of the queue -->
    <div
      class="fl-code offer"
      :style="{
        left: `${OFFER.x - OFFER.w / 2}px`,
        top: `${ROW}px`,
        width: `${OFFER.w}px`
      }"
    >
      <code v-for="(l, i) in offerCode" :key="`${s}${i}`" v-html="l"></code>
    </div>
    <div
      class="fl-code take"
      :style="{ left: `${TAKE.x - TAKE.w / 2}px`, top: `${ROW}px`, width: `${TAKE.w}px` }"
    >
      <code v-for="(l, i) in takeCode" :key="`${s}${i}`" v-html="l"></code>
    </div>

    <!-- The spans -->
    <div
      v-for="c in cards"
      :key="c.id"
      class="fl-card"
      :class="c.id"
      :style="{
        left: `${pos(c).x - CARD.w / 2}px`,
        top: `${pos(c).y}px`,
        '--thread': color(c.id)
      }"
    >
      <i
        v-if="c.id !== 'run'"
        class="fl-knot in"
        :class="{ root: c.id === 'deliver' && s === 1 }"
      ></i>
      <i
        v-if="c.id === 'run' || c.id === 'deliver'"
        class="fl-knot out"
      ></i>
      <span class="fl-sub">{{ c.sub[s] }}</span>
      <span class="fl-span">
        <i class="fl-dot" :style="{ background: serviceColors[c.service] }"></i>
        {{ c.span }}
      </span>
    </div>

    <div
      class="fl-badge"
      :style="{
        left: `${pos(byId('run')).x + CARD.w / 2 + 18}px`,
        top: `${pos(byId('run')).y + 16}px`
      }"
    >
      trace <b>4bf9…4736</b>
    </div>
    <div
      class="fl-new-trace"
      :style="{
        right: `${W - LANE_B.x - LANE_B.w + PAD}px`,
        top: `${(ROW + CARD.h + DELIVER_Y) / 2}px`
      }"
    >
      <span class="fl-kind">{{ s === 2 ? "same" : "new" }}</span>
      trace <b>{{ s === 2 ? "4bf9…4736" : "9c1e…a01f" }}</b>
    </div>
  </div>
</template>

<style scoped>
.fl {
  position: relative;
  font-family: "JetBrains Mono", monospace;
}
.fl.still,
.fl.still * {
  transition: none !important;
  animation: none !important;
}

/* Fibers as lanes */
.fl-lane {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  box-sizing: border-box;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--fg) 2.5%, transparent);
  transition: width 0.9s cubic-bezier(0.65, 0, 0.35, 1), opacity 0.5s ease;
}
.fl-lane.b {
  border-color: color-mix(in srgb, var(--orphan) 35%, var(--border));
  opacity: 0;
  transition: opacity 0.5s ease 0.7s;
}
.fl:not(.s0) .fl-lane.b {
  opacity: 1;
}
.fl-head {
  display: flex;
  white-space: nowrap;
  align-items: center;
  gap: 12px;
}
.fl-fiber {
  font-size: 15px;
  font-weight: 700;
  color: var(--fg);
}
.fl-origin {
  margin-top: 3px;
  font-size: 13px;
  color: var(--muted);
}
.fl-ctx {
  padding: 1px 8px;
  border-radius: 5px;
  font-size: 12px;
  border: 1px solid;
}
.fl-ctx.ok {
  color: var(--trace);
  border-color: color-mix(in srgb, var(--trace) 40%, transparent);
}
.fl-ctx.bad {
  color: var(--orphan);
  border-color: color-mix(in srgb, var(--orphan) 45%, transparent);
}

.fl-svg {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}
.fl-thread {
  fill: none;
  stroke: var(--c);
  stroke-width: 3;
  stroke-linecap: round;
  transition: stroke 0.6s ease;
}
.fl-arrow-head,
.fl-fork-head {
  fill: var(--subtle);
}
.fl-fork-line {
  fill: none;
  stroke: var(--subtle);
  stroke-width: 2;
  stroke-dasharray: 5 5;
}
.fl-layer {
  position: absolute;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  border: 1px dashed var(--border-strong);
  border-radius: 8px;
  font-size: 13px;
  color: var(--muted);
}
.fl-fork {
  position: absolute;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--subtle);
}
.fl-flow path {
  fill: none;
  stroke: var(--subtle);
  stroke-width: 2;
}
.fl-flow,
.fl-fork-line,
.fl-fork,
.fl-layer,
.fl-code,
.fl-queue,
.fl-queue-label,
.fl-crossing,
.fl-new-trace {
  opacity: 0;
  transition: opacity 0.5s ease 0.7s;
}
.fl:not(.s0)
  :is(.fl-flow, .fl-fork-line, .fl-fork, .fl-layer, .fl-code, .fl-queue, .fl-queue-label, .fl-crossing, .fl-new-trace) {
  opacity: 1;
}
/* The span rides along in the message */
.s2 .fl-flow path {
  stroke: var(--trace);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 1 7;
}
.s2 .fl-arrow-head {
  fill: var(--trace);
}

/* The queue: a pipe with a job dropped into it */
.fl-queue-label {
  position: absolute;
  transform: translateX(-50%);
  font-size: 13px;
  font-weight: 700;
  color: var(--fg-2);
}
.fl-queue {
  position: absolute;
  box-sizing: border-box;
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 2px solid var(--border-strong);
  border-left-style: dashed;
  border-radius: 8px;
  background: var(--bg);
}
.fl-slot {
  flex: 1;
  display: grid;
  place-items: center;
  border-radius: 4px;
  background: color-mix(in srgb, var(--fg) 5%, transparent);
}
.fl-job {
  position: relative;
  width: 26px;
  height: 22px;
  border-radius: 4px;
  background: #e5e7eb;
  opacity: 0;
  transform: translateY(-34px);
  transition:
    opacity 0.3s ease 1s,
    transform 0.6s cubic-bezier(0.3, 1.4, 0.5, 1) 1s;
}
.fl:not(.s0) .fl-job {
  opacity: 1;
  transform: none;
}
.fl-job em {
  position: absolute;
  right: -5px;
  top: -5px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--trace);
  opacity: 0;
}
.fl-job em {
  transition: opacity 0.4s ease;
}
.s2 .fl-job em {
  opacity: 1;
}
.fl-crossing {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 7px;
  transform: translate(-50%, -50%);
  font-size: 13px;
  font-weight: 700;
  color: var(--orphan);
  white-space: nowrap;
}
.s2 .fl-crossing {
  color: var(--trace);
}
.fl-mark {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  font-size: 11px;
  color: #0b0b0c;
  background: var(--orphan);
}
.s2 .fl-mark {
  background: var(--trace);
}

/* The code each fiber runs */
.fl-code {
  position: absolute;
  box-sizing: border-box;
  height: var(--card-h);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
}
.fl-code code {
  padding: 0;
  background: none !important;
  font-size: 12.5px;
  color: var(--fg-2);
  white-space: nowrap;
}
.fl-code code + code {
  font-size: 11.5px;
}
.fl-code :deep(.k) {
  color: #c084fc;
}
.fl-code :deep(.f) {
  color: #60a5fa;
}
.fl-code :deep(.c) {
  color: var(--subtle);
}
.fl-code :deep(.sp) {
  color: var(--trace);
  font-weight: 700;
}

/* Spans */
.fl-card {
  position: absolute;
  width: var(--card-w);
  height: var(--card-h);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 0 14px;
  /* The border takes the colour of the trace the span belongs to */
  border: 1px solid color-mix(in srgb, var(--thread) 55%, var(--border));
  border-radius: 10px;
  background: var(--card);
  transition:
    left 0.9s cubic-bezier(0.65, 0, 0.35, 1),
    top 0.9s cubic-bezier(0.65, 0, 0.35, 1),
    border-color 0.6s ease;
}
.fl-sub {
  font-size: 12px;
  color: var(--subtle);
  white-space: nowrap;
}
.s1 .fl-card.deliver .fl-sub {
  color: var(--orphan);
}
.s2 .fl-card.deliver .fl-sub {
  color: var(--trace);
}
.fl-span {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 15px;
  font-weight: 600;
  color: var(--fg);
  white-space: nowrap;
}
.fl-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.fl-knot {
  position: absolute;
  left: 50%;
  width: 11px;
  height: 11px;
  margin-left: -5.5px;
  border-radius: 50%;
  background: var(--thread);
  transition: background 0.6s ease;
}
.fl-knot.in {
  top: -6px;
}
.fl-knot.out {
  bottom: -6px;
}
/* A fresh root: the trace starts here, from nothing */
.fl-knot.root {
  box-sizing: border-box;
  width: 13px;
  height: 13px;
  margin-left: -6.5px;
  top: -7px;
  border: 2px solid var(--orphan);
  background: var(--bg);
}

.fl-badge,
.fl-new-trace {
  position: absolute;
  padding: 3px 10px;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, var(--trace) 40%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--trace) 8%, var(--bg));
}
.fl-badge {
  transition:
    left 0.9s cubic-bezier(0.65, 0, 0.35, 1),
    top 0.9s cubic-bezier(0.65, 0, 0.35, 1);
}
.fl-badge b,
.s2 .fl-new-trace b {
  color: var(--trace);
  font-weight: 600;
}
.fl-new-trace {
  display: flex;
  align-items: center;
  gap: 8px;
  transform: translateY(-50%);
  border-color: color-mix(in srgb, var(--orphan) 45%, transparent);
  background: color-mix(in srgb, var(--orphan) 8%, var(--bg));
}
.fl-new-trace b {
  color: var(--orphan);
  font-weight: 600;
}
.s2 .fl-new-trace {
  border-color: color-mix(in srgb, var(--trace) 40%, transparent);
  background: color-mix(in srgb, var(--trace) 8%, var(--bg));
}
.fl-kind {
  padding: 0 7px;
  border-radius: 4px;
  font-weight: 700;
  color: #0b0b0c;
  background: var(--orphan);
}
.s2 .fl-kind {
  background: var(--trace);
}
</style>
