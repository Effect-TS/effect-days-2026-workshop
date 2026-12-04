<script setup lang="ts">
// Solution 2: progressive disclosure. AGENTS.md as a transit map: a short hub file whose
// lines lead, stop by stop, to the guide or source for each area of the repo (the routes
// and stops are the ones this repo's AGENTS.md names). Each click opens one line and a
// train rides it to the end, so the agent loads one route, not the whole map.
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const HUB = { x: 120, y: 180 }

interface Line {
  readonly name: string
  readonly color: string
  readonly points: ReadonlyArray<readonly [number, number]>
  readonly stops: ReadonlyArray<
    { readonly at: readonly [number, number]; readonly label: string }
  >
}
const lines: ReadonlyArray<Line> = [
  {
    name: "Effect code",
    color: "#34d399",
    points: [
      [120, 180],
      [260, 40],
      [1080, 40]
    ],
    stops: [
      { at: [420, 40], label: "docs/agents/effect-guidance.md" },
      { at: [700, 40], label: ".repos/effect/LLMS.md" },
      { at: [960, 40], label: "packages/*" }
    ]
  },
  {
    name: "Web app",
    color: "#a78bfa",
    points: [
      [120, 180],
      [190, 110],
      [1080, 110]
    ],
    stops: [
      { at: [420, 110], label: "docs/architecture/web-app.md" },
      { at: [700, 110], label: "90_ui: index · basics" },
      { at: [960, 110], label: "one chapter" }
    ]
  },
  {
    name: "Infrastructure",
    color: "#60a5fa",
    points: [
      [120, 180],
      [1080, 180]
    ],
    stops: [
      { at: [420, 180], label: "effect-guidance.md#alchemy" },
      { at: [700, 180], label: ".repos/alchemy-effect" },
      { at: [960, 180], label: "examples/" }
    ]
  },
  {
    name: "Running app",
    color: "#fbbf24",
    points: [
      [120, 180],
      [200, 260],
      [860, 260]
    ],
    stops: [
      { at: [420, 260], label: "docs/agents/telemetry.md" },
      { at: [630, 260], label: "gcx" },
      { at: [810, 260], label: "effect-ui MCP" }
    ]
  },
  {
    name: "Before handing back",
    color: "#f472b6",
    points: [
      [120, 180],
      [120, 340],
      [700, 340]
    ],
    stops: [
      { at: [420, 340], label: "pnpm check" },
      { at: [640, 340], label: "pnpm test" }
    ]
  }
]

const d = (line: Line) =>
  line.points.map(([px, py], i) => `${i ? "L" : "M"}${px},${py}`).join(" ")
const length = (line: Line) =>
  line.points.slice(1).reduce(
    (n, [px, py], i) =>
      n + Math.hypot(px - line.points[i]![0], py - line.points[i]![1]),
    0
  )
const lit = (i: number) => props.step > i
const riding = (i: number) => live && props.step === i + 1
</script>

<template>
  <div class="cs" :class="{ still: !live }">
    <svg class="cs-map" width="1136" height="370" aria-hidden="true">
      <g
        v-for="(line, i) in lines"
        :key="line.name"
        class="cs-line"
        :class="{ lit: lit(i) }"
      >
        <path class="cs-track" :d="d(line)" />
        <path
          class="cs-route"
          :d="d(line)"
          :stroke="line.color"
          :style="{
            strokeDasharray: length(line),
            strokeDashoffset: lit(i) ? 0 : length(line)
          }"
        />
        <g
          v-for="(stop, s) in line.stops"
          :key="stop.label"
          class="cs-stop"
          :style="{ '--s': s, '--c': line.color }"
        >
          <circle :cx="stop.at[0]" :cy="stop.at[1]" r="7" />
          <text :x="stop.at[0]" :y="stop.at[1] - 16" text-anchor="middle">
            {{ stop.label }}
          </text>
        </g>
        <circle
          v-if="riding(i)"
          class="cs-train"
          r="6"
          :fill="line.color"
          :style="{ offsetPath: `path('${d(line)}')` }"
        />
      </g>
      <g class="cs-hub">
        <rect :x="HUB.x - 62" :y="HUB.y - 26" width="124" height="52" rx="26" />
        <text
          :x="HUB.x"
          :y="HUB.y - 2"
          text-anchor="middle"
          class="cs-hub-name"
        >
          AGENTS.md
        </text>
        <text
          :x="HUB.x"
          :y="HUB.y + 15"
          text-anchor="middle"
          class="cs-hub-sub"
        >
          32 lines
        </text>
      </g>
    </svg>

    <div class="cs-legend">
      <div
        v-for="(line, i) in lines"
        :key="line.name"
        class="cs-legend-row"
        :class="{ lit: lit(i) }"
        :style="{ '--c': line.color }"
      >
        <i></i><span>{{ line.name }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cs {
  position: relative;
  height: 370px;
  margin-top: 20px;
}
.cs.still * {
  transition: none !important;
  animation: none !important;
}
.cs-map {
  position: absolute;
  left: 0;
  top: 0;
  overflow: visible;
}
.cs-track {
  fill: none;
  stroke: var(--border);
  stroke-width: 8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.cs-route {
  fill: none;
  stroke-width: 8;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke-dashoffset 1.6s cubic-bezier(0.65, 0, 0.35, 1);
}
.cs-stop circle {
  fill: var(--bg);
  stroke: var(--border-strong);
  stroke-width: 3;
  transition: stroke 0.3s ease, fill 0.3s ease;
}
.cs-stop text {
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  fill: var(--subtle);
  transition: fill 0.3s ease;
}
.cs-line.lit .cs-stop circle {
  stroke: var(--c);
  fill: var(--fg);
  transition-delay: calc(0.4s + var(--s) * 0.35s);
}
.cs-line.lit .cs-stop text {
  fill: var(--fg);
  transition-delay: calc(0.4s + var(--s) * 0.35s);
}
.cs-train {
  offset-distance: 0%;
  offset-rotate: 0deg;
  filter: drop-shadow(0 0 8px currentColor);
  animation: cs-ride 1.6s cubic-bezier(0.65, 0, 0.35, 1) forwards;
}
@keyframes cs-ride {
  to {
    offset-distance: 100%;
  }
}
.cs-hub rect {
  fill: var(--fg);
}
.cs-hub-name {
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  font-weight: 700;
  fill: var(--bg);
}
.cs-hub-sub {
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  fill: var(--border-strong);
}
.cs-legend {
  position: absolute;
  right: 0;
  top: 200px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
}
.cs-legend-row {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 15px;
  color: var(--subtle);
  transition: color 0.3s ease;
}
.cs-legend-row i {
  width: 26px;
  height: 6px;
  border-radius: 3px;
  background: var(--border-strong);
  transition: background 0.3s ease;
}
.cs-legend-row.lit {
  color: var(--fg);
}
.cs-legend-row.lit i {
  background: var(--c);
}
</style>
