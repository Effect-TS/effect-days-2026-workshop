<script setup lang="ts">
// The app as a box with one socket per edge. Production implementations sit on the
// left, test implementations on the right; click 1 unplugs every left cable and plugs
// the right ones into the same sockets. Nothing inside the box changes.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"
import { edges, envColor, middle } from "./layerSwap"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const testing = computed(() => props.step >= 1)
const rowY = (i: number) => 230 + i * 80
</script>

<template>
  <div class="lp" :class="{ still: !live, testing }">
    <svg width="1136" height="470" aria-hidden="true">
      <!-- The app -->
      <rect class="lp-box" x="380" y="20" width="376" height="430" rx="18" />
      <text class="lp-box-name" x="400" y="54">The app</text>
      <g
        v-for="(m, i) in middle"
        :key="m"
        class="lp-tile"
        :style="{ '--d': `${i * 0.6}s` }"
      >
        <rect
          :x="400 + (i % 2) * 172"
          :y="72 + Math.floor(i / 2) * 54"
          width="164"
          height="44"
          rx="8"
        />
        <circle
          class="lp-led"
          :cx="416 + (i % 2) * 172"
          :cy="94 + Math.floor(i / 2) * 54"
          r="4"
        />
        <text :x="428 + (i % 2) * 172" :y="99 + Math.floor(i / 2) * 54">
          {{ m }}
        </text>
      </g>
      <!-- Above the line: the same in every environment. Below: swapped. -->
      <line class="lp-divider" x1="380" y1="186" x2="756" y2="186" />

      <g v-for="(e, i) in edges" :key="e.seam">
        <path
          class="lp-trace"
          :d="`M 389 ${rowY(i)} H 420 M 716 ${rowY(i)} H 747`"
        />
        <rect
          class="lp-port"
          x="420"
          :y="rowY(i) - 22"
          width="296"
          height="44"
          rx="10"
        />
        <text class="lp-seam" x="568" :y="rowY(i) + 6" text-anchor="middle">
          {{ e.seam }}
        </text>
        <circle class="lp-socket prod" cx="380" :cy="rowY(i)" r="9" />
        <circle class="lp-socket test" cx="756" :cy="rowY(i)" r="9" />

        <!-- Production, left -->
        <g class="lp-dev prod" :style="{ '--c': envColor.production }">
          <rect x="20" :y="rowY(i) - 30" width="230" height="60" rx="10" />
          <text x="135" :y="rowY(i) + 6" text-anchor="middle">
            {{ e.production }}
          </text>
          <path
            class="lp-cable"
            :d="`M 250 ${rowY(i)} C 310 ${rowY(i)}, 320 ${rowY(i)}, 371 ${rowY(i)}`"
          />
        </g>

        <!-- Test, right -->
        <g class="lp-dev test" :style="{ '--c': envColor.test }">
          <rect x="886" :y="rowY(i) - 30" width="230" height="60" rx="10" />
          <text x="1001" :y="rowY(i) + 6" text-anchor="middle">
            {{ e.test }}
          </text>
          <path
            class="lp-cable"
            :d="`M 886 ${rowY(i)} C 826 ${rowY(i)}, 816 ${rowY(i)}, 765 ${rowY(i)}`"
          />
        </g>
      </g>

      <text class="lp-env prod" x="135" y="170" text-anchor="middle">
        production
      </text>
      <text class="lp-env test" x="1001" y="170" text-anchor="middle">
        test
      </text>
    </svg>
  </div>
</template>

<style scoped>
.lp {
  margin-top: 8px;
}
.lp.still * {
  transition: none !important;
}
svg {
  overflow: visible;
}
text {
  font-family: "JetBrains Mono", monospace;
}
.lp-box {
  fill: var(--card);
  stroke: var(--border-strong);
  stroke-width: 2;
}
.lp-box-name {
  font-size: 22px;
  font-weight: 700;
  fill: var(--fg);
  font-family: "Inter", sans-serif;
}
.lp-tile rect {
  fill: var(--bg);
  stroke: var(--border-strong);
}
.lp-tile text {
  font-size: 14px;
  fill: var(--fg);
}
.lp-led {
  fill: var(--fg-2);
  animation: lp-blink 2.4s ease-in-out infinite;
  animation-delay: var(--d);
}
@keyframes lp-blink {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.25;
  }
}
.lp-divider {
  stroke: var(--border-strong);
  stroke-width: 2;
}
.still .lp-led {
  animation: none;
}
/* Each port takes the colour of whatever is plugged into it. */
.lp-port,
.lp-trace,
.lp-socket.prod {
  --c: #60a5fa;
}
.testing .lp-port,
.testing .lp-trace,
.lp-socket.test {
  --c: var(--brand);
}
.lp-port {
  fill: color-mix(in srgb, var(--c) 10%, var(--card));
  stroke: var(--c);
  stroke-width: 2;
  transition: fill 0.5s ease 0.6s, stroke 0.5s ease 0.6s;
}
.lp-trace {
  stroke: var(--c);
  stroke-width: 3;
  transition: stroke 0.5s ease 0.6s;
}
.lp-seam {
  font-size: 17px;
  font-weight: 700;
  fill: var(--fg);
}
.lp-socket {
  fill: var(--bg);
  stroke: var(--border-strong);
  stroke-width: 3;
  transition: fill 0.4s ease, stroke 0.4s ease;
}
.lp-socket.prod,
.testing .lp-socket.test {
  fill: var(--c);
  stroke: var(--c);
}
.testing .lp-socket.prod,
.lp-socket.test {
  fill: var(--bg);
  stroke: var(--border-strong);
}
.lp-dev rect {
  fill: color-mix(in srgb, var(--c) 12%, var(--bg));
  stroke: var(--c);
  stroke-width: 2;
}
.lp-dev text {
  font-size: 15px;
  fill: var(--fg);
}
.lp-cable {
  fill: none;
  stroke: var(--c);
  stroke-width: 5;
  stroke-linecap: round;
  stroke-dasharray: 140;
  transition: stroke-dashoffset 0.7s ease, opacity 0.4s ease;
}
.lp-dev.prod .lp-cable {
  stroke-dashoffset: 0;
}
.lp-dev.test .lp-cable {
  stroke-dashoffset: 140;
}
.lp-dev.test {
  opacity: 0.35;
  transition: opacity 0.5s ease 0.4s;
}
.lp-dev.prod {
  transition: opacity 0.5s ease 0.2s;
}
.testing .lp-dev.prod {
  opacity: 0.35;
}
.testing .lp-dev.prod .lp-cable {
  stroke-dashoffset: 140;
}
.testing .lp-dev.test {
  opacity: 1;
}
.testing .lp-dev.test .lp-cable {
  stroke-dashoffset: 0;
  transition-delay: 0.5s;
}
.lp-env {
  font-size: 14px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  transition: fill 0.4s ease;
}
.lp-env.prod {
  fill: #60a5fa;
}
.lp-env.test {
  fill: var(--subtle);
}
.testing .lp-env.prod {
  fill: var(--subtle);
}
.testing .lp-env.test {
  fill: var(--brand);
}
</style>
