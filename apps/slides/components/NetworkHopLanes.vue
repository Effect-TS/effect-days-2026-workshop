<script setup lang="ts">
// One live-results connect (GET /api/live/polls/7) as a trace viewer would draw it, split
// by the place each span runs in. Each place (Browser, Worker, Durable Object) is a faint
// band with its name on the left; between two bands sits the network. The span names
// form one tree, with thin connector lines that keep going across the bands, and the
// bars all carry a muted trace colour because they are one trace. Each click is one hop:
// an arrow drops from the sending span into the new span, with the carrier on its left
// and the W3C traceparent value (`00-<trace id>-<parent id>-01`) on its right, the trace
// id in emerald and the parent id (the sender, whose bar now shows that id) in the one
// accent. The last hop (the first SSE message) carries the same two ids, but the browser
// starts its own trace with a link back (web.LiveStream.received in LiveStream.ts), so
// its arrow is dashed and its row is grey.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 1136
const ROW = 42
const BAR = 18
const PAD = 7
const GAP = 52
const HEAD = 44

// The tree column: a dot per span, indented by depth, and the name after it.
const TREE_X = 160
const INDENT = 22
const DOT_R = 4.5

const TRACE_ID = "7a3f9c2e1b6d48f0a5c3e9d27b14f6a8"
const short = (id: string) => `${id.slice(0, 4)}…`

// The places, top to bottom, each with the rows of the spans it holds.
const placeDefs = [
  { at: 0, name: "Browser", rows: 2 },
  { at: 1, name: "Worker", rows: 1 },
  { at: 2, name: "Durable Object", rows: 1 },
  { at: 3, name: "Browser", rows: 1 }
]
let top = HEAD
const rowY: Array<number> = []
const places = placeDefs.map((p) => {
  const band = { ...p, y: top, h: p.rows * ROW + PAD * 2 }
  for (let r = 0; r < p.rows; r++) rowY.push(top + PAD + r * ROW)
  top += band.h + GAP
  return band
})
const H = top - GAP + 4

interface Span {
  readonly at: number
  readonly name: string
  readonly depth: number
  readonly x: number
  readonly w: number
  readonly id?: string
  readonly own?: boolean
}

const spans = ([
  { at: 0, name: "web.LiveStream.connect", depth: 0, x: 500, w: 600 },
  {
    at: 0,
    name: "GET /api/live/polls/:pollId",
    depth: 1,
    x: 512,
    w: 576,
    id: "a1c4e7f20b3d5968"
  },
  {
    at: 1,
    name: "GET /api/live/polls/:pollId",
    depth: 2,
    x: 524,
    w: 548,
    id: "5e9b2d7c4f1a0386"
  },
  {
    at: 2,
    name: "LiveUpdates.subscribe",
    depth: 3,
    x: 536,
    w: 112,
    id: "c27f0e8b9d4a6135"
  },
  {
    at: 3,
    name: "web.LiveStream.received",
    depth: 0,
    x: 630,
    w: 12,
    own: true
  }
] as ReadonlyArray<Span>).map((s, i) => ({
  ...s,
  y: rowY[i],
  cx: TREE_X + DOT_R + s.depth * INDENT,
  cy: rowY[i] + ROW / 2 + 0.5
}))

// The tree: an elbow from each span's parent dot down to its own dot. The trace is one
// chain, so every parent is the row above; the received span is a root of its own.
const edges = spans.flatMap((span, i) => {
  if (span.own || i === 0) return []
  const parent = spans[i - 1]
  const r = 6
  return [{
    at: span.at,
    d: `M ${parent.cx} ${parent.cy + DOT_R} V ${
      span.cy - r
    } Q ${parent.cx} ${span.cy}, ${parent.cx + r} ${span.cy} H ${span.cx}`
  }]
})

// Each hop: the span that sends it, the span it lands in, and what carries it. `open`
// and `close` are what sits around the traceparent value in that carrier:
// HttpTraceContext.toHeaders (effect), RpcTraceContext.ts (alchemy-effect) and the live
// message schema (packages/domain/src/Live.ts).
const hops = [
  {
    at: 1,
    from: 1,
    to: 2,
    carrier: "HTTP header",
    open: "traceparent: ",
    close: ""
  },
  {
    at: 2,
    from: 2,
    to: 3,
    carrier: "RPC last argument",
    open: "{ \"~alchemy/traceparent\": \"",
    close: "\" }"
  },
  {
    at: 3,
    from: 3,
    to: 4,
    carrier: "SSE message field",
    open: "traceparent: \"",
    close: "\"",
    link: true
  }
].map((hop) => {
  const from = spans[hop.from]
  const to = spans[hop.to]
  return {
    ...hop,
    parent: from.id!,
    x: to.x + 6.5,
    y1: from.y + ROW / 2 + BAR / 2 + 3,
    y2: to.y + ROW / 2 - BAR / 2 - 3,
    mid: (from.y + ROW + to.y) / 2
  }
})
// A sending span shows its id once its hop has gone out.
const sentAt = (i: number) => hops.find((h) => h.from === i)?.at ?? 99
</script>

<template>
  <div class="nh" :class="{ still: !live }">
    <div class="nh-stage" :style="{ width: `${W}px`, height: `${H}px` }">
      <div class="nh-head mono">
        trace <b>{{ short(TRACE_ID) }}</b>
      </div>

      <div
        v-for="(p, i) in places"
        :key="`p${i}`"
        class="nh-band fade"
        :class="{ shown: step >= p.at }"
        :style="{ top: `${p.y}px`, height: `${p.h}px` }"
      >
        <span>{{ p.name }}</span>
      </div>

      <svg class="nh-lines" :width="W" :height="H" aria-hidden="true">
        <path
          v-for="(edge, i) in edges"
          :key="`e${i}`"
          class="nh-edge fade"
          :class="{ shown: step >= edge.at }"
          :d="edge.d"
        />
        <circle
          v-for="(span, i) in spans"
          :key="`d${i}`"
          class="nh-dot fade"
          :class="{ shown: step >= span.at, own: span.own }"
          :cx="span.cx"
          :cy="span.cy"
          :r="DOT_R"
        />
        <g
          v-for="(hop, i) in hops"
          :key="`a${i}`"
          class="nh-arrow fade"
          :class="{ shown: step >= hop.at, link: hop.link }"
        >
          <path :d="`M ${hop.x} ${hop.y1} L ${hop.x} ${hop.y2 - 1}`" />
          <path
            :d="`M ${hop.x - 5} ${hop.y2 - 7} L ${hop.x} ${hop.y2} L ${hop.x + 5} ${
              hop.y2 - 7
            }`"
          />
        </g>
      </svg>

      <template v-for="(span, i) in spans" :key="`s${i}`">
        <div
          class="nh-name mono fade"
          :class="{ shown: step >= span.at, own: span.own }"
          :style="{
            top: `${span.y}px`,
            left: `${span.cx + DOT_R + 10}px`
          }"
        >
          {{ span.name }}
        </div>
        <div
          class="nh-bar mono"
          :class="{ shown: step >= span.at, own: span.own }"
          :style="{
            top: `${span.y + ROW / 2 - BAR / 2}px`,
            left: `${span.x}px`,
            width: `${span.w}px`
          }"
        >
          <span
            v-if="span.id"
            class="fade"
            :class="{ shown: step >= sentAt(i) }"
          >{{ short(span.id) }}</span>
        </div>
      </template>

      <template v-for="(hop, i) in hops" :key="`w${i}`">
        <div
          class="nh-carrier mono fade"
          :class="{ shown: step >= hop.at }"
          :style="{ top: `${hop.mid}px`, right: `${W - hop.x + 16}px` }"
        >
          {{ hop.carrier }}
        </div>
        <div
          class="nh-value mono fade"
          :class="{ shown: step >= hop.at }"
          :style="{ top: `${hop.mid}px`, left: `${hop.x + 16}px` }"
        >
          <span class="nh-dim">{{ hop.open }}00-</span><b class="nh-tid">{{
            short(TRACE_ID)
          }}</b><span class="nh-dim">-</span><b class="nh-pid">{{
            short(hop.parent)
          }}</b><span class="nh-dim">-01{{ hop.close }}</span>
        </div>
      </template>

      <div
        class="nh-note mono fade"
        :class="{ shown: step >= 3 }"
        :style="{
          top: `${spans[4].y + ROW / 2}px`,
          left: `${spans[4].x + spans[4].w + 18}px`
        }"
      >
        new trace · link → <b class="nh-pid">{{ short(hops[2].parent) }}</b>
      </div>
    </div>
  </div>
</template>

<style scoped>
.nh {
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
  --accent: #7cc4fa;
  --span: color-mix(in srgb, var(--brand) 36%, var(--bg));
  --own: color-mix(in srgb, var(--fg) 24%, var(--bg));
  margin-top: 10px;
}
.nh.still * {
  transition: none !important;
}
.nh-stage {
  position: relative;
}
.fade {
  opacity: 0;
  transition: opacity 0.4s ease;
}
.fade.shown {
  opacity: 1;
}

.nh-head {
  position: absolute;
  top: 0;
  left: 0;
  font-size: 18px;
  color: var(--muted);
}
.nh-head b {
  color: var(--brand);
  font-weight: 700;
}

.nh-band {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  padding-left: 16px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--fg) 4%, transparent);
  font-size: 16px;
  font-weight: 600;
  color: var(--muted);
}

.nh-lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.nh-edge {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 1.5;
}
.nh-dot {
  fill: var(--brand);
}
.nh-dot.own {
  fill: var(--subtle);
}
.nh-arrow {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.nh-arrow.link path:first-child {
  stroke-dasharray: 5 6;
}

.nh-name {
  position: absolute;
  display: flex;
  align-items: center;
  height: 42px;
  font-size: 16px;
  white-space: nowrap;
  color: var(--fg-2);
}
.nh-name.own {
  color: var(--muted);
}
.nh-bar {
  position: absolute;
  height: 18px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  padding-left: 14px;
  box-sizing: border-box;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  background: var(--span);
  white-space: nowrap;
  overflow: hidden;
  transform-origin: left;
  transform: scaleX(0);
  transition: transform 0.6s var(--ease) 0.3s;
}
.nh-bar.own {
  background: var(--own);
}
.nh-bar.shown {
  transform: none;
}

.nh-carrier,
.nh-value,
.nh-note {
  position: absolute;
  transform: translateY(-50%);
  white-space: nowrap;
}
.nh-carrier {
  font-size: 13px;
  color: var(--subtle);
}
.nh-value {
  font-size: 16px;
  white-space: pre;
}
.nh-value b,
.nh-note b {
  font-weight: 700;
}
.nh-dim {
  color: var(--subtle);
}
.nh-tid {
  color: var(--brand);
}
.nh-pid {
  color: var(--accent);
}
.nh-note {
  font-size: 15px;
  color: var(--muted);
  transition-delay: 0.4s;
}
</style>
