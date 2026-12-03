<script setup lang="ts">
// Lecture 1 cold open. A rules file that never stops growing scrolls past while its line
// count climbs. Click 1 shows the agent's thinking as it reads the `as any` rule, weighs
// it, and casts anyway, while the rule lights up in the file.
import { onSlideEnter, onSlideLeave, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, ref, watch } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// The rules file we've all written.
const AS_ANY = "- Never use `as any`"
const RULES: ReadonlyArray<string> = [
  "## Effect",
  "- Use Effect.gen for sequential code",
  AS_ANY,
  "- Always `yield*` an Effect. Never drop one",
  "- Do NOT use try/catch inside Effect.gen",
  "- ALWAYS use Effect.fn for service methods",
  "- Tagged errors only. No `new Error()`",
  "- Never call Effect.runPromise inside an Effect",
  "## Code style",
  "- Never console.log. Use Effect.log",
  "- Do not disable lint rules",
  "- Seriously, do not disable lint rules",
  "- IMPORTANT: run pnpm check before you finish",
  "- IMPORTANT: actually run pnpm check",
  "## Reminders",
  "- CRITICAL: re-read this file before every change",
  "- `yield*`, not `yield`",
  "- !!! THE TESTS MUST PASS !!!",
  "- Please."
]
const VISIBLE = 13
const LINE_H = 24
const START = 212 // the file is already long when we arrive
const RATE = 3.2 // lines per second

const offset = ref(START)
const lines = computed(() => {
  const first = Math.floor(offset.value)
  return Array.from({ length: VISIBLE + 1 }, (_, i) => {
    const n = first + i
    return { n, text: RULES[n % RULES.length]! }
  })
})
const shift = computed(() => -(offset.value % 1) * LINE_H)
const total = computed(() => Math.floor(offset.value) + VISIBLE)

// Clock, and when click 1 landed, for the thinking trace.
const clock = ref(0)
const diffedAt = ref(Number.NEGATIVE_INFINITY)
const sinceDiff = computed(
  () => (Number.isFinite(diffedAt.value) ? clock.value - diffedAt.value : 1e9)
)
watch(
  () => props.step,
  (step, was) => {
    if (step >= 1 && was < 1) {
      diffedAt.value = live
        ? clock.value
        : Number.NEGATIVE_INFINITY
    }
    if (step < 1) diffedAt.value = Number.NEGATIVE_INFINITY
  }
)

let frame = 0
let last = 0
const tick = (now: number) => {
  const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
  last = now
  clock.value += dt
  offset.value += dt * RATE
  frame = requestAnimationFrame(tick)
}
const stop = () => {
  cancelAnimationFrame(frame)
  last = 0
}
onSlideEnter(() => {
  if (!live) return
  stop()
  offset.value = START
  frame = requestAnimationFrame(tick)
})
onSlideLeave(stop)
onBeforeUnmount(stop)

// The agent weighs the rule, and nothing stops it.
const THOUGHT =
  "AGENTS.md says never use `as any`. But these types won't line up and the user wants this fixed now. I'll cast it for now and clean it up later."
const CPS = 48
const typed = computed(() =>
  Math.max(
    0,
    Math.min(THOUGHT.length, Math.floor((sinceDiff.value - 0.6) * CPS))
  )
)
const thinking = computed(() => props.step >= 1 && typed.value < THOUGHT.length)
</script>

<template>
  <div
    class="co"
    :class="{ still: !live, diffed: step >= 1, typed: !thinking }"
  >
    <div class="co-file">
      <div class="co-file-bar mono">
        <span>AGENTS.md</span>
        <span class="co-file-count">{{ total }} lines</span>
      </div>
      <div class="co-file-body">
        <div
          class="co-file-scroll"
          :style="{ transform: `translateY(${shift}px)` }"
        >
          <div
            v-for="line in lines"
            :key="line.n"
            class="co-line mono"
            :class="{ head: line.text.startsWith('##'), broken: line.text === AS_ANY }"
          >
            <span class="co-ln">{{ line.n }}</span><span>{{ line.text }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="co-panel co-think-panel">
      <div class="co-think-head mono"><i></i><span>Thinking</span></div>
      <p class="co-think-body">
        {{ THOUGHT.slice(0, typed) }}<span
          v-if="thinking"
          class="co-caret"
        ></span>
      </p>
      <code class="co-add co-think-code"
      >+ return (order as any).customer.email</code>
    </div>
  </div>
</template>

<style scoped>
.co {
  position: relative;
  height: 360px;
  margin-top: 26px;
}
.co.still * {
  transition: none !important;
  animation: none !important;
}
.co-file {
  position: absolute;
  left: 0;
  top: 0;
  width: 560px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  overflow: hidden;
  transition: transform 0.8s cubic-bezier(0.65, 0, 0.35, 1), opacity 0.6s ease;
}
.co-file-bar {
  display: flex;
  justify-content: space-between;
  padding: 10px 16px;
  font-size: 13px;
  color: var(--muted);
  border-bottom: 1px solid var(--border);
}
.co-file-count {
  color: var(--fg-2);
  font-variant-numeric: tabular-nums;
}
.co-file-body {
  position: relative;
  height: 312px;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(
    transparent,
    black 12%,
    black 82%,
    transparent
  );
  mask-image: linear-gradient(transparent, black 12%, black 82%, transparent);
}
.co-file-scroll {
  padding: 4px 0;
  will-change: transform;
}
.co-line {
  position: relative;
  display: flex;
  gap: 18px;
  height: 24px;
  align-items: center;
  padding: 0 16px;
  font-size: 14px;
  white-space: nowrap;
  color: var(--fg-2);
  transition: color 0.3s ease, background 0.3s ease;
}
.co-line.head {
  color: var(--brand);
}
.co-ln {
  width: 3ch;
  text-align: right;
  color: var(--subtle);
  font-variant-numeric: tabular-nums;
}
/* Once click 1 lands, the rule the agent is about to break lights up as it scrolls past. */
.diffed .co-line.broken {
  color: #fca5a5;
  background: color-mix(in srgb, #f87171 14%, transparent);
  box-shadow: inset 3px 0 0 #f87171;
}
/* Click 1: the agent's thinking. */
.co-panel {
  position: absolute;
  right: 0;
  top: 22px;
  width: 610px;
  padding: 0 0 14px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--bg);
  box-shadow: 0 30px 60px rgba(0, 0, 0, 0.55);
  opacity: 0;
  transform: translateX(40px);
  transition: opacity 0.5s ease, transform 0.7s cubic-bezier(0.2, 0.7, 0.2, 1);
  z-index: 2;
}
.diffed .co-panel {
  opacity: 1;
  transform: none;
}
.co .co-add {
  padding: 0;
  background: none;
  font-size: 15px;
  color: #86efac;
}
.co-think-panel {
  padding: 16px 18px 16px;
}
.co-think-head {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.co-think-head i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--brand);
  transform: rotate(45deg);
}
.diffed:not(.typed) .co-think-head i {
  animation: co-pulse 1s ease-in-out infinite;
}
@keyframes co-pulse {
  50% {
    opacity: 0.3;
    transform: rotate(45deg) scale(0.7);
  }
}
.co .co-think-body {
  min-height: 5.8em;
  margin: 10px 0 0 3px;
  padding-left: 16px;
  border-left: 2px solid var(--border-strong);
  font-size: 19px;
  font-style: italic;
  line-height: 1.45;
  color: var(--muted);
}
.co-caret {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.12em;
  background: var(--muted);
}
.co .co-think-code {
  display: block;
  margin-top: 16px;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, #f87171 45%, var(--border));
  border-radius: 8px;
  color: #fca5a5;
  opacity: 0;
  transition: opacity 0.4s ease;
}
.typed.diffed .co-think-code {
  opacity: 1;
}
</style>
