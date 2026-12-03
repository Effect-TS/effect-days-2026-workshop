<script setup lang="ts">
// The agent's loop at its real speed, powered by effect-tsgo. Click 1 sets a dot going
// round edit → effect-tsgo → diagnostic → fix, one lap every 4 s (the time `pnpm check`
// takes here), with a lap counter; the diagnostic station shows a different real rule
// each lap. Clicks 2 and 3 show what makes the loop fast and what makes it precise,
// from the @effect/tsgo README and CLI.
import { onSlideEnter, onSlideLeave, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, ref, watch } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const LAP = 4 // seconds, one pnpm check
const R = 150
// Rules `pnpm lint` reported on code in this repo.
const RULES = [
  "floating-effect",
  "layer-merge-all-with-dependencies",
  "catch-unfailable-effect",
  "leaking-requirements",
  "outdated-api",
  "try-catch-in-effect-gen"
]

const groups = [
  {
    title: "Fast",
    items: [
      {
        tool: "Native compiler",
        what: "Runs on TypeScript-Go (tsgo) or tsrs, whichever you use"
      },
      {
        tool: "effect-tsgo tsc",
        what: "Effect rules run inside the type check, in one pass"
      },
      {
        tool: "effect-tsgo oxlint",
        what: "The same rules in Oxlint. That's our pnpm lint"
      }
    ]
  },
  {
    title: "Precise",
    items: [
      {
        tool: "156 diagnostics",
        what: "Read the error and requirement types of every Effect"
      },
      {
        tool: "quick fixes · 22 refactors",
        what: "The fix is one action away in the editor"
      },
      {
        tool: "--format json",
        what: "Structured diagnostics for agents, or github-actions for CI"
      }
    ]
  }
]

const clock = ref(0)
const startedAt = ref(Number.NEGATIVE_INFINITY)
const elapsed = computed(
  () => (Number.isFinite(startedAt.value) ? clock.value - startedAt.value : 0)
)
const laps = computed(() => Math.floor(elapsed.value / LAP))
const angle = computed(() => -90 + ((elapsed.value % LAP) / LAP) * 360)
const rule = computed(() => RULES[laps.value % RULES.length]!)
watch(
  () => props.step,
  (step, was) => {
    if (step >= 1 && was < 1) startedAt.value = clock.value
    if (step < 1) startedAt.value = Number.NEGATIVE_INFINITY
  }
)

let frame = 0
let last = 0
const tick = (now: number) => {
  const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
  last = now
  clock.value += dt
  frame = requestAnimationFrame(tick)
}
const stop = () => {
  cancelAnimationFrame(frame)
  last = 0
}
onSlideEnter(() => {
  if (!live) return
  stop()
  if (props.step >= 1) startedAt.value = clock.value
  frame = requestAnimationFrame(tick)
})
onSlideLeave(stop)
onBeforeUnmount(stop)

const at = (deg: number, r = R) => ({
  x: Math.cos((deg * Math.PI) / 180) * r,
  y: Math.sin((deg * Math.PI) / 180) * r
})
const stations = [
  { label: "Edit", sub: "the agent writes code", angle: -90 },
  { label: "effect-tsgo", sub: "pnpm check · ≈ 4 s", angle: 0, brand: true },
  { label: "Diagnostic", sub: "", angle: 90, rule: true },
  { label: "Fix", sub: "the one it names", angle: 180 }
]
</script>

<template>
  <div class="fc" :class="{ still: !live, running: step >= 1 }">
    <div class="fc-loop">
      <svg
        width="420"
        height="400"
        viewBox="-210 -200 420 400"
        aria-hidden="true"
      >
        <circle class="fc-ring" r="150" />
        <circle
          v-if="step >= 1"
          class="fc-dot"
          r="9"
          :cx="at(angle).x"
          :cy="at(angle).y"
        />
      </svg>
      <div
        v-for="s in stations"
        :key="s.label"
        class="fc-station"
        :class="{ brand: s.brand }"
        :style="{
          left: `${210 + at(s.angle, 150).x}px`,
          top: `${200 + at(s.angle, 150).y}px`
        }"
      >
        <b :class="{ mono: s.brand }">{{ s.label }}</b>
        <span v-if="s.rule" :key="rule" class="fc-rule mono">✕ {{ rule }}</span>
        <span v-else class="mono">{{ s.sub }}</span>
      </div>
      <div class="fc-center">
        <b>{{ laps }}</b>
        <span class="mono">laps</span>
      </div>
    </div>

    <div class="fc-side">
      <div
        v-for="(g, gi) in groups"
        :key="g.title"
        class="fc-group"
        :class="{ on: step >= gi + 2 }"
      >
        <b class="fc-group-head">{{ g.title }}</b>
        <div
          v-for="(item, i) in g.items"
          :key="item.tool"
          class="fc-item"
          :style="{ '--i': i }"
        >
          <span class="fc-item-tool mono">{{ item.tool }}</span>
          <span class="fc-item-what">{{ item.what }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fc {
  display: grid;
  grid-template-columns: 420px 1fr;
  gap: 64px;
  align-items: center;
  margin-top: 10px;
}
.fc.still * {
  transition: none !important;
  animation: none !important;
}
.fc-loop {
  position: relative;
  width: 420px;
  height: 400px;
}
.fc-ring {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 2;
  stroke-dasharray: 6 8;
  transition: stroke 0.4s ease;
}
.running .fc-ring {
  stroke: color-mix(in srgb, var(--brand) 50%, transparent);
  stroke-dasharray: none;
}
.fc-dot {
  fill: var(--brand);
  filter: drop-shadow(0 0 10px var(--brand));
}
.fc-station {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 14px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--bg);
  transform: translate(-50%, -50%);
  white-space: nowrap;
}
.fc-station.brand {
  border-color: color-mix(in srgb, var(--brand) 55%, var(--border));
  background: color-mix(in srgb, var(--brand) 10%, var(--bg));
}
.fc-station b {
  font-size: 16px;
  color: var(--fg);
}
.fc-station.brand b {
  color: var(--brand);
}
.fc-station span {
  font-size: 11.5px;
  color: var(--muted);
}
.fc-station .fc-rule {
  color: #f87171;
  animation: fc-in 0.35s ease;
}
@keyframes fc-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
.fc-center {
  position: absolute;
  left: 210px;
  top: 200px;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  opacity: 0.25;
  transition: opacity 0.4s ease;
}
.running .fc-center {
  opacity: 1;
}
.fc-center b {
  font-size: 64px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.04em;
  color: var(--fg);
  font-variant-numeric: tabular-nums;
}
.fc-center span {
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
}
.fc-side {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
/* Two matching cards: Fast and Precise. */
.fc-group {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  opacity: 0;
  transform: translateY(12px);
  transition:
    opacity 0.4s ease,
    transform 0.5s cubic-bezier(0.2, 0.8, 0.3, 1.1);
}
.fc-group.on {
  opacity: 1;
  transform: none;
}
.fc-group-head {
  padding: 18px 22px 14px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--fg);
}
.fc-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  margin: 0 22px;
  padding: 14px 0;
  border-top: 1px solid var(--border);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.35s ease, transform 0.35s ease;
  transition-delay: calc(0.2s + var(--i) * 0.15s);
}
.fc-group.on .fc-item {
  opacity: 1;
  transform: none;
}
.fc-item-tool {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--brand);
}
.fc-item-what {
  font-size: 15px;
  line-height: 1.4;
  color: var(--fg-2);
}
</style>
