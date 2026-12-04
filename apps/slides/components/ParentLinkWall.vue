<script setup lang="ts">
// Slide 6: one vote, drawn twice on the same time axis as a trace viewer would. Click 0
// is the wall, what we'd get if every hop used a parent: the vote's request, its
// WorkshopRoom.respond, the LiveUpdates.flush that broadcasts it and one
// web.LiveStream.received per open browser, all in one trace that scrolls forever.
// Click 1 is what the app really does: the same spans, at the same times, split into
// their own traces. The vote's trace ends at the commit; the flush is a root linked to
// the votes in its batch (LiveUpdates.ts); each browser's received span is a root
// linked to the flush (senderLinks in LiveStream.ts). Colours are the places of the
// slide before: browser violet, Worker orange, Durable Object blue. Each trace has a
// colour swatch beside its id; a link is a pill in its target trace's colour, set just
// before the linking span's bar, since a link points back in time.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const linked = computed(() => props.step >= 1)

const W = 1136
const H = 476
const ROW = 28
const BAR = 14
const LANE = { x: 540, w: 440 }
const laneX = (pct: number) => LANE.x + (LANE.w * pct) / 100

const place = {
  browser: "#a78bfa",
  worker: "#fb923c",
  object: "#60a5fa"
} as const

// Trace ids, each with a colour: the swatch on its card, and the pill of any link to it.
const VOTE = { id: "9d1b", color: "var(--brand)" }
const FLUSH = { id: "e4c2", color: "#fbbf24" }
const BROWSER_IDS = ["3f80", "b51a", "06ce"]

// The trace cards of click 1, in px inside the stage.
const cards = [
  { top: 86, rows: 4, trace: VOTE },
  { top: 220, rows: 2, trace: FLUSH },
  ...BROWSER_IDS.map((id, i) => ({
    top: 298 + i * 48,
    rows: 1,
    trace: { id, color: "var(--muted)" }
  }))
]
const PAD = 6
const cardRowTop = (card: number, row: number) =>
  cards[card].top + PAD + row * ROW

// Each span: where it sits on the wall (row, depth) and in its own trace (card, row,
// depth), and its bar on the shared time axis, as a percentage of the lane.
interface Span {
  readonly name: string
  readonly color: string
  readonly wall: { readonly row: number; readonly depth: number }
  readonly linked?: {
    readonly card: number
    readonly row: number
    readonly depth: number
  }
  readonly x: number
  readonly w: number
}

const spans: ReadonlyArray<Span> = [
  {
    name: "web.Respond",
    color: place.browser,
    wall: { row: 0, depth: 0 },
    linked: { card: 0, row: 0, depth: 0 },
    x: 0,
    w: 10
  },
  {
    name: "PUT /api/participant/polls/:pollId/response",
    color: place.browser,
    wall: { row: 1, depth: 1 },
    linked: { card: 0, row: 1, depth: 1 },
    x: 0.5,
    w: 9
  },
  {
    name: "PUT /api/participant/polls/:pollId/response",
    color: place.worker,
    wall: { row: 2, depth: 2 },
    linked: { card: 0, row: 2, depth: 2 },
    x: 1.2,
    w: 7
  },
  {
    name: "WorkshopRoom.respond",
    color: place.object,
    wall: { row: 3, depth: 3 },
    linked: { card: 0, row: 3, depth: 3 },
    x: 2.5,
    w: 4.5
  },
  {
    name: "LiveUpdates.flush",
    color: place.object,
    wall: { row: 4, depth: 4 },
    linked: { card: 1, row: 0, depth: 0 },
    x: 58,
    w: 8
  },
  {
    name: "WorkshopRoom.getResults",
    color: place.object,
    wall: { row: 5, depth: 5 },
    linked: { card: 1, row: 1, depth: 1 },
    x: 58.2,
    w: 2
  },
  ...[0, 1, 2, 3, 4].map((i) => ({
    name: "web.LiveStream.received",
    color: place.browser,
    wall: { row: 6 + i, depth: 5 },
    linked: i < 3 ? { card: 2 + i, row: 0, depth: 0 } : undefined,
    x: 69 + ((i * 37) % 7) * 0.7,
    w: 0.8
  }))
]

const WALL_TOP = 86
const top = (span: Span) =>
  linked.value && span.linked
    ? cardRowTop(span.linked.card, span.linked.row)
    : WALL_TOP + span.wall.row * ROW
const depth = (span: Span) =>
  linked.value && span.linked ? span.linked.depth : span.wall.depth
// A first child's line starts just below its parent's dot; a later sibling's continues the line
// from the sibling above, so the vertical guide stays unbroken.
const firstChild = (i: number) =>
  i > 0 && depth(spans[i - 1]!) < depth(spans[i]!)
const gone = (span: Span) => linked.value && !span.linked

// The links of click 1: a pill just before the linking span's bar, naming the span it
// links to and that span's trace.
const barOf = (name: string, card: number): Span => {
  const span = spans.find((span) =>
    span.name === name && span.linked?.card === card
  )
  if (span === undefined) throw new Error(`No ${name} in card ${card}`)
  return span
}
const links = [
  {
    from: barOf("LiveUpdates.flush", 1),
    to: barOf("WorkshopRoom.respond", 0),
    trace: VOTE,
    more: "+2"
  },
  ...[2, 3, 4].map((card) => ({
    from: barOf("web.LiveStream.received", card),
    to: barOf("LiveUpdates.flush", 1),
    trace: FLUSH,
    more: undefined
  }))
]
const rowMid = (span: Span) =>
  span.linked ? cardRowTop(span.linked.card, span.linked.row) + ROW / 2 : 0

const ticks = [
  { x: 0, label: "0 ms" },
  { x: 50, label: "150 ms" },
  { x: 100, label: "300 ms" }
]
</script>

<template>
  <div class="plwall" :class="{ still: !live, linked }">
    <div class="pl-stage" :style="{ width: `${W}px`, height: `${H}px` }">
      <header class="pl-head">
        <div class="pl-title mono">
          <span class="pl-dot" :style="{ background: place.browser }"></span>
          web.Respond
        </div>
        <div class="pl-attrs mono">
          <span class="pl-total pl-wall-only"><b>1</b> trace · <b>200+</b>
            spans</span>
          <span class="pl-total pl-link-only"><b>202</b> traces</span>
        </div>
      </header>
      <div
        class="pl-axis mono"
        :style="{ left: `${LANE.x}px`, width: `${LANE.w}px` }"
      >
        <span
          v-for="t in ticks"
          :key="t.x"
          class="pl-tick"
          :style="{ left: `${t.x}%` }"
        >{{ t.label }}</span>
      </div>

      <!-- Click 1: one card per trace -->
      <div
        v-for="(card, i) in cards"
        :key="`c${i}`"
        class="pl-card"
        :style="{
          top: `${card.top}px`,
          height: `${card.rows * ROW + 2 * PAD}px`,
          transitionDelay: `${300 + i * 60}ms`,
          '--c': card.trace.color
        }"
      >
        <span
          class="pl-trace mono"
          :style="{ top: `${PAD + ROW / 2}px`, '--c': card.trace.color }"
        >
          <i class="pl-swatch"></i>
          trace <b>{{ card.trace.id }}</b>
        </span>
      </div>

      <!-- The spans: rows of the wall, then rows of their own traces -->
      <template v-for="(span, i) in spans" :key="i">
        <div
          class="pl-name mono"
          :class="{ gone: gone(span), deep: span.wall.depth >= 5 }"
          :style="{ top: `${top(span)}px`, paddingLeft: `${depth(span) * 26}px` }"
        >
          <i
            class="pl-guide"
            :class="{ hidden: depth(span) === 0, first: firstChild(i) }"
            :style="{ left: `${Math.max(depth(span) - 1, 0) * 26 + 4}px` }"
          ></i>
          <span class="pl-dot" :style="{ background: span.color }"></span>
          {{ span.name }}
        </div>
        <div
          class="pl-bar"
          :class="{ gone: gone(span) }"
          :style="{
            top: `${top(span) + ROW / 2 - BAR / 2}px`,
            height: `${BAR}px`,
            left: `${laneX(span.x)}px`,
            width: `${Math.max((LANE.w * span.w) / 100, 4)}px`,
            background: span.color
          }"
        >
        </div>
      </template>

      <!-- Click 0: the wall runs off the bottom -->
      <div class="pl-fade"></div>
      <div class="pl-more mono">… 195 more browsers</div>
      <div class="pl-scroll"><i></i></div>

      <!-- Click 1: the links -->
      <div
        v-for="(link, i) in links"
        :key="`l${i}`"
        class="pl-link mono"
        :style="{
          right: `${W - laneX(link.from.x) + 12}px`,
          top: `${rowMid(link.from)}px`,
          transitionDelay: `${650 + i * 90}ms`,
          '--c': link.trace.color
        }"
      >
        <span class="pl-link-label">link</span>
        <i class="pl-swatch"></i>
        <b>{{ link.trace.id }}</b>
        <span>{{ link.to.name }}</span>
        <em v-if="link.more">{{ link.more }}</em>
      </div>
      <div class="pl-rest mono" :style="{ top: `${cards[4].top + 48}px` }">
        + 197 more, one per open browser
      </div>
    </div>
  </div>
</template>

<style scoped>
.plwall {
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
  margin-top: 4px;
}
.plwall.still *,
.plwall.still {
  transition: none !important;
}
.pl-stage {
  position: relative;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}

/* Header and axis */
.pl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 52px;
  padding: 0 22px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.pl-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 17px;
  font-weight: 600;
  color: var(--fg);
  transition: opacity 0.4s ease;
}
.linked .pl-title {
  opacity: 0;
}
.pl-attrs {
  display: flex;
  gap: 8px;
  font-size: 13px;
  color: var(--muted);
}
.pl-attrs > span {
  padding: 3px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
}
.pl-attrs b {
  color: var(--fg);
  font-weight: 600;
}
.pl-attrs .pl-total {
  border-color: color-mix(in srgb, #f87171 50%, transparent);
}
.pl-attrs .pl-total b {
  color: #f87171;
}
.pl-attrs .pl-total.pl-link-only {
  border-color: color-mix(in srgb, var(--brand) 50%, transparent);
}
.pl-attrs .pl-total.pl-link-only b {
  color: var(--brand);
}
.pl-link-only,
.linked .pl-wall-only {
  display: none;
}
.linked .pl-link-only {
  display: inline-block;
}
.pl-axis {
  position: absolute;
  top: 52px;
  height: 26px;
  border-bottom: 1px solid var(--border);
}
.pl-tick {
  position: absolute;
  bottom: 5px;
  white-space: nowrap;
  transform: translateX(-50%);
  font-size: 12px;
  color: var(--subtle);
}
.pl-tick:first-child {
  transform: none;
}
.pl-tick:last-child {
  transform: translateX(-100%);
}

/* Span rows */
.pl-name {
  position: absolute;
  left: 22px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 28px;
  font-size: 15px;
  white-space: nowrap;
  color: var(--fg-2);
  transition:
    top 0.9s var(--ease),
    padding-left 0.9s var(--ease),
    opacity 0.4s ease;
}
.pl-name.deep {
  color: var(--muted);
}
.pl-guide {
  /* A later sibling's line reaches up past the row above, so it joins that sibling's line
     above its rounded corner and the vertical guide stays unbroken. */
  position: absolute;
  top: -22px;
  width: 16px;
  height: 36px;
  border-left: 1px solid var(--border-strong);
  border-bottom: 1px solid var(--border-strong);
  border-bottom-left-radius: 6px;
  transition: left 0.9s var(--ease), opacity 0.3s ease;
}
.pl-guide.first {
  /* Start below the parent's dot: each row is its own stacking context (opacity), so a later
     row's line would otherwise paint over the dot. */
  top: -8px;
  height: 22px;
}
.pl-guide.hidden {
  opacity: 0;
}
.pl-dot {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.pl-bar {
  position: absolute;
  z-index: 1;
  border-radius: 4px;
  transition: top 0.9s var(--ease), opacity 0.4s ease;
}
.gone {
  opacity: 0;
}

/* The wall's overflow */
.pl-fade {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  height: 110px;
  background: linear-gradient(to bottom, transparent, var(--card) 80%);
  pointer-events: none;
  transition: opacity 0.4s ease;
}
.pl-more {
  position: absolute;
  left: 126px;
  bottom: 14px;
  z-index: 2;
  font-size: 14px;
  color: var(--muted);
  transition: opacity 0.4s ease;
}
.pl-scroll {
  position: absolute;
  top: 86px;
  right: 10px;
  bottom: 12px;
  width: 6px;
  border-radius: 3px;
  background: var(--border);
  transition: opacity 0.4s ease;
}
.pl-scroll i {
  display: block;
  width: 6px;
  height: 22px;
  border-radius: 3px;
  background: var(--subtle);
}
.linked .pl-fade,
.linked .pl-more,
.linked .pl-scroll {
  opacity: 0;
}

/* Click 1: traces and links */
.pl-card {
  position: absolute;
  left: 10px;
  right: 10px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: color-mix(in srgb, var(--card) 85%, transparent);
  opacity: 0;
  transition: opacity 0.5s ease;
}
/* Each card: a swatch in its trace's colour. */
.pl-trace {
  position: absolute;
  right: 18px;
  display: flex;
  align-items: center;
  gap: 8px;
  transform: translateY(-50%);
  font-size: 13px;
  color: var(--muted);
}
.pl-trace b {
  font-weight: 700;
  color: var(--c);
}
.pl-swatch {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: var(--c);
}
.pl-link {
  position: absolute;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 24px;
  padding: 0 10px;
  font-size: 13px;
  white-space: nowrap;
  color: var(--fg-2);
  border: 1px solid color-mix(in srgb, var(--c) 45%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--c) 10%, var(--bg));
  transform: translateY(-50%);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.pl-link .pl-swatch {
  width: 8px;
  height: 8px;
}
.pl-link-label {
  color: var(--subtle);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 11px;
}
.pl-link b {
  font-weight: 700;
  color: var(--c);
}
.pl-link em {
  font-style: normal;
  color: var(--muted);
}
.pl-rest {
  position: absolute;
  left: 22px;
  font-size: 14px;
  color: var(--muted);
  opacity: 0;
  transition: opacity 0.4s ease 0.9s;
}
.linked .pl-card,
.linked .pl-link,
.linked .pl-rest {
  opacity: 1;
}
</style>
