<script setup lang="ts">
// A fiber tree drawn top-down, with the current span's trace as a coloured thread that
// every fork carries into its child. With a `cut`, the click it names cuts one branch:
// the thread snaps at the cut, and the subtree drifts sideways and becomes its own trace,
// either an accidental orphan or on purpose with a dashed link back (slide 4). The tree
// and the cut are data (fiberParent.ts); print shows the final frame.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"
import {
  CARD,
  serviceColors,
  threadColors,
  type ThreadNode,
  type ThreadTree
} from "./fiberParent"

const props = defineProps<{ step: number; tree: ThreadTree }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Print and export show the last frame.
const s = computed(() => (live ? props.step : Number.MAX_SAFE_INTEGER))

const byId = computed(() => new Map(props.tree.nodes.map((n) => [n.id, n])))
const cut = computed(() => props.tree.cut)
const isCut = computed(() => cut.value !== undefined && s.value >= cut.value.at)

// The cut node and everything below it move together.
const inSubtree = (node: ThreadNode): boolean => {
  if (!cut.value) return false
  let n: ThreadNode | undefined = node
  while (n) {
    if (n.id === cut.value.node) return true
    n = n.parent ? byId.value.get(n.parent) : undefined
  }
  return false
}
const fixed = computed(() => props.tree.nodes.filter((n) => !inSubtree(n)))
const moved = computed(() => props.tree.nodes.filter(inSubtree))
const cutNode = computed(() => cut.value && byId.value.get(cut.value.node))
const cutParent = computed(() =>
  cutNode.value?.parent ? byId.value.get(cutNode.value.parent) : undefined
)

const offset = computed(() =>
  isCut.value && cut.value
    ? `translate(${cut.value.dx}px, ${cut.value.dy ?? 0}px)`
    : "none"
)
const movedColor = computed(() =>
  isCut.value && cut.value
    ? threadColors[cut.value.kind]
    : threadColors.trace
)

// An edge leaves the parent's bottom centre and enters the child's top centre.
const edge = (from: ThreadNode, to: { x: number; y: number }) => {
  const y0 = from.y + CARD.h
  const mid = (to.y - y0) / 2
  return `M ${from.x} ${y0} C ${from.x} ${y0 + mid}, ${to.x} ${
    to.y - mid
  }, ${to.x} ${to.y}`
}
const edgesOf = (nodes: ReadonlyArray<ThreadNode>) =>
  nodes.flatMap((n) => {
    const parent = n.parent ? byId.value.get(n.parent) : undefined
    return parent && n.id !== cut.value?.node
      ? [{ id: n.id, d: edge(parent, n) }]
      : []
  })

// Where the thread snaps: this far along the cut edge, from the parent's end.
const SNAP = 0.38
const snapPoint = computed(() => {
  const p = cutParent.value
  const c = cutNode.value
  if (!p || !c) return { x: 0, y: 0 }
  const y0 = p.y + CARD.h
  const mid = (c.y - y0) / 2
  const t = SNAP
  const u = 1 - t
  const bez = (a: number, b: number, cc: number, d: number) =>
    u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * cc + t * t * t * d
  return {
    x: bez(p.x, p.x, c.x, c.x),
    y: bez(y0, y0 + mid, c.y - mid, c.y)
  }
})
const linkPath = computed(() => {
  const p = cutParent.value
  const c = cutNode.value
  if (!p || !c || !cut.value) return ""
  return edge(p, { x: c.x + cut.value.dx, y: c.y + (cut.value.dy ?? 0) })
})

const left = (n: ThreadNode) => `${n.x - CARD.w / 2}px`
const hasChildren = (n: ThreadNode) =>
  props.tree.nodes.some((c) => c.parent === n.id)
</script>

<template>
  <div
    class="ft"
    :class="{ still: !live, cut: isCut }"
    :style="{
      width: `${tree.width}px`,
      height: `${tree.height}px`,
      '--card-w': `${CARD.w}px`,
      '--card-h': `${CARD.h}px`,
      '--trace': threadColors.trace,
      '--moved': movedColor
    }"
  >
    <!-- The part of the tree that stays put -->
    <svg
      class="ft-svg"
      :width="tree.width"
      :height="tree.height"
      aria-hidden="true"
    >
      <path
        v-for="e in edgesOf(fixed)"
        :key="e.id"
        class="ft-thread"
        :d="e.d"
      />
      <template v-if="cutParent && cutNode">
        <path
          class="ft-thread ft-cut-edge"
          :d="edge(cutParent, cutNode)"
          pathLength="1"
        />
        <path
          v-if="cut?.kind === 'link'"
          class="ft-link"
          :d="linkPath"
        />
      </template>
    </svg>

    <div
      v-for="n in fixed"
      :key="n.id"
      class="ft-card"
      :style="{ left: left(n), top: `${n.y}px`, '--thread': 'var(--trace)' }"
    >
      <i class="ft-knot in" v-if="n.parent"></i>
      <i class="ft-knot out" v-if="hasChildren(n)"></i>
      <span class="ft-fiber">{{ n.fiber }}</span>
      <span class="ft-span">
        <i class="ft-dot" :style="{ background: serviceColors[n.service] }"></i>
        {{ n.span }}
      </span>
    </div>

    <div
      class="ft-badge"
      :style="{
        left: `${tree.nodes[0].x + CARD.w / 2 + 24}px`,
        top: `${tree.nodes[0].y + 18}px`
      }"
    >
      trace <b>{{ tree.trace }}</b>
    </div>

    <!-- The cut: where the thread snaps -->
    <div
      v-if="cut"
      class="ft-snap"
      :class="[cut.kind, { left: cut.labelSide === 'left' }]"
      :style="{ left: `${snapPoint.x}px`, top: `${snapPoint.y}px` }"
    >
      <span class="ft-x">✕</span>
      <span class="ft-snap-label">{{ cut.label }}</span>
    </div>

    <!-- The subtree that drifts off on the cut -->
    <div class="ft-moved" :style="{ transform: offset }">
      <svg
        class="ft-svg"
        :width="tree.width"
        :height="tree.height"
        aria-hidden="true"
      >
        <path
          v-for="e in edgesOf(moved)"
          :key="e.id"
          class="ft-thread moved"
          :d="e.d"
        />
      </svg>
      <div
        v-for="n in moved"
        :key="n.id"
        class="ft-card"
        :style="{ left: left(n), top: `${n.y}px`, '--thread': 'var(--moved)' }"
      >
        <i
          class="ft-knot in"
          :class="{ root: n.id === cut?.node }"
        ></i>
        <i class="ft-knot out" v-if="hasChildren(n)"></i>
        <span class="ft-fiber">{{ n.fiber }}</span>
        <span class="ft-span">
          <i
            class="ft-dot"
            :style="{ background: serviceColors[n.service] }"
          ></i>
          {{ n.span }}
        </span>
      </div>
      <div
        v-if="cut && cutNode"
        class="ft-new-trace"
        :class="cut.kind"
        :style="{ left: `${cutNode.x + 24}px`, top: `${cutNode.y - 14}px` }"
      >
        <span class="ft-kind">{{
          cut.kind === "orphan" ? "orphan" : "new root"
        }}</span>
        trace <b>{{ cut.trace }}</b>
      </div>
    </div>

    <slot :cut="isCut" />
  </div>
</template>

<style scoped>
.ft {
  position: relative;
  font-family: "JetBrains Mono", monospace;
}
.ft.still *,
.ft.still {
  transition: none !important;
  animation: none !important;
}
.ft-svg {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.ft-thread {
  fill: none;
  stroke: var(--trace);
  stroke-width: 3;
  stroke-linecap: round;
  transition: stroke 0.6s ease;
}
.ft-thread.moved {
  stroke: var(--moved);
}
.ft-cut-edge {
  stroke-dasharray: 1 0;
  transition: stroke-dasharray 0.5s ease;
}
.cut .ft-cut-edge {
  stroke-dasharray: 0.38 1;
}
.ft-link {
  fill: none;
  stroke: var(--moved);
  stroke-width: 2;
  stroke-dasharray: 6 6;
  opacity: 0;
  transition: opacity 0.5s ease 0.6s;
}
.cut .ft-link {
  opacity: 0.9;
}

.ft-card {
  position: absolute;
  width: var(--card-w);
  height: var(--card-h);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 0 16px;
  /* The border takes the colour of the trace the span belongs to */
  border: 1px solid color-mix(in srgb, var(--thread) 55%, var(--border));
  border-radius: 10px;
  background: var(--card);
  transition: border-color 0.6s ease;
}
.ft-fiber {
  font-size: 13px;
  color: var(--subtle);
  white-space: nowrap;
}
.ft-span {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 17px;
  font-weight: 600;
  color: var(--fg);
  white-space: nowrap;
}
.ft-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
/* Where the thread enters and leaves a card */
.ft-knot {
  position: absolute;
  left: 50%;
  width: 11px;
  height: 11px;
  margin-left: -5.5px;
  border-radius: 50%;
  background: var(--thread);
  transition: background 0.6s ease;
}
.ft-knot.in {
  top: -6px;
}
.ft-knot.out {
  bottom: -6px;
}
/* A fresh root: the thread starts here, from nothing */
.cut .ft-moved .ft-knot.root {
  background: var(--bg);
  border: 2px solid var(--moved);
  box-sizing: border-box;
  width: 13px;
  height: 13px;
  margin-left: -6.5px;
  top: -7px;
}

.ft-badge,
.ft-new-trace {
  position: absolute;
  padding: 3px 10px;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, var(--trace) 40%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--trace) 8%, var(--bg));
}
.ft-badge b {
  color: var(--trace);
  font-weight: 600;
}
.ft-new-trace {
  display: flex;
  align-items: center;
  gap: 8px;
  /* Above the card's right half, clear of the knot the link comes into */
  transform: translateY(-100%);
  border-color: color-mix(in srgb, var(--moved) 45%, transparent);
  background: color-mix(in srgb, var(--moved) 8%, var(--bg));
  opacity: 0;
  transition: opacity 0.4s ease 0.5s;
}
.cut .ft-new-trace {
  opacity: 1;
}
.ft-new-trace b {
  color: var(--moved);
  font-weight: 600;
}
.ft-kind {
  padding: 0 7px;
  border-radius: 4px;
  font-weight: 700;
  color: #0b0b0c;
  background: var(--moved);
}

.ft-snap {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 10px;
  transform: translate(-11px, -50%);
  opacity: 0;
  transition: opacity 0.3s ease 0.2s;
  white-space: nowrap;
}
.cut .ft-snap {
  opacity: 1;
}
.ft-snap.left {
  flex-direction: row-reverse;
  transform: translate(calc(-100% + 11px), -50%);
}
.ft-x {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  font-size: 13px;
  font-weight: 700;
  color: #0b0b0c;
  background: #f87171;
}
.ft-snap.link .ft-x {
  background: #fbbf24;
}
.ft-snap-label {
  font-size: 15px;
  font-weight: 700;
  color: #f87171;
}
.ft-snap.link .ft-snap-label {
  color: #fbbf24;
}

.ft-moved {
  position: absolute;
  inset: 0;
  transition: transform 0.9s cubic-bezier(0.65, 0, 0.35, 1) 0.25s;
}
</style>
