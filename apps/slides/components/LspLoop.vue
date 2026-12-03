<script setup lang="ts">
// The agent's loop with the Effect LSP in it, as a transcript. The agent writes a layer
// that plain TypeScript accepts; click 1 brings the diagnostic (verbatim, including the
// fix it names); click 2 types the agent's reasoning; click 3 applies the fix; click 4
// runs the check, which passes.
import { onSlideEnter, onSlideLeave, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, ref, watch } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const MESSAGE =
  "This layer provides Db which is required by another layer in the same Layer.mergeAll call. Layer.mergeAll creates layers in parallel, so dependencies between layers will not be satisfied. Consider moving this layer into a Layer.provideMerge after the Layer.mergeAll."
const THOUGHT =
  "Layer.mergeAll builds both layers at the same time, so PaymentsLive never gets its Db. The diagnostic says to provide it with Layer.provideMerge instead."

const CPS = 50
const clock = ref(0)
const thoughtAt = ref(Number.NEGATIVE_INFINITY)
const typed = computed(() =>
  Number.isFinite(thoughtAt.value)
    ? Math.max(
      0,
      Math.min(
        THOUGHT.length,
        Math.floor((clock.value - thoughtAt.value - 0.3) * CPS)
      )
    )
    : THOUGHT.length
)
const thinking = computed(() =>
  props.step === 2 && typed.value < THOUGHT.length
)
watch(
  () => props.step,
  (step, was) => {
    thoughtAt.value = live && step === 2 && was < 2
      ? clock.value
      : Number.NEGATIVE_INFINITY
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
  frame = requestAnimationFrame(tick)
})
onSlideLeave(stop)
onBeforeUnmount(stop)
</script>

<template>
  <div class="ll" :class="{ still: !live }">
    <div class="ll-entry shown">
      <div class="ll-who mono">
        <i class="agent"></i>agent · edit src/server/AppLayer.ts
      </div>
      <code class="ll-diff add" :class="{ struck: step >= 3 }"
      >+ export const AppLive = Layer.mergeAll(DbLive, PaymentsLive)</code>
    </div>

    <div class="ll-entry" :class="{ shown: step >= 1 }">
      <div class="ll-who mono">
        <i class="lsp"></i>Effect LSP ·
        effecttsgo(layer-merge-all-with-dependencies)
      </div>
      <p class="ll-diag">{{ MESSAGE }}</p>
    </div>

    <div class="ll-entry" :class="{ shown: step >= 2 }">
      <div class="ll-who mono">
        <i class="think" :class="{ pulsing: thinking }"></i>Thinking
      </div>
      <p class="ll-thought">
        {{ THOUGHT.slice(0, typed) }}<span
          v-if="thinking"
          class="ll-caret"
        ></span>
      </p>
    </div>

    <div class="ll-entry" :class="{ shown: step >= 3 }">
      <div class="ll-who mono">
        <i class="agent"></i>agent · edit src/server/AppLayer.ts
      </div>
      <code class="ll-diff del"
      >- export const AppLive = Layer.mergeAll(DbLive, PaymentsLive)</code>
      <code class="ll-diff add"
      >+ export const AppLive =
        PaymentsLive.pipe(Layer.provideMerge(DbLive))</code>
    </div>

    <div class="ll-entry" :class="{ shown: step >= 4 }">
      <div class="ll-who mono"><i class="agent"></i>agent · run pnpm check</div>
      <div class="ll-pass mono">✓ fmt · lint · typecheck · no problems</div>
    </div>
  </div>
</template>

<style scoped>
.ll {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 980px;
  margin-top: 22px;
}
.ll.still * {
  transition: none !important;
  animation: none !important;
}
.ll-entry {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-left: 16px;
  border-left: 2px solid var(--border-strong);
  opacity: 0;
  transform: translateY(8px);
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.ll-entry.shown {
  opacity: 1;
  transform: none;
}
.ll-who {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--muted);
}
.ll-who i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  transform: rotate(45deg);
}
.ll-who i.agent {
  background: var(--fg-2);
}
.ll-who i.lsp {
  background: #f87171;
}
.ll-who i.think {
  background: var(--brand);
}
.ll-who i.pulsing {
  animation: ll-pulse 1s ease-in-out infinite;
}
@keyframes ll-pulse {
  50% {
    opacity: 0.3;
    transform: rotate(45deg) scale(0.7);
  }
}
.ll .ll-diff {
  display: block;
  padding: 5px 12px;
  font-size: 14px;
  border-radius: 6px;
  background: var(--card);
  transition: opacity 0.4s ease, text-decoration-color 0.4s ease;
}
.ll .ll-diff.add {
  color: #86efac;
}
.ll .ll-diff.add.struck {
  opacity: 0.4;
  text-decoration: line-through;
}
.ll .ll-diff.del {
  color: #fca5a5;
}
.ll .ll-diag {
  margin: 0;
  padding: 8px 14px;
  font-size: 15px;
  line-height: 1.4;
  border: 1px solid color-mix(in srgb, #f87171 40%, var(--border));
  border-radius: 8px;
  background: color-mix(in srgb, #f87171 6%, var(--bg));
  color: var(--fg);
}
.ll .ll-thought {
  margin: 0;
  min-height: 2.8em;
  font-size: 17px;
  font-style: italic;
  line-height: 1.45;
  color: var(--muted);
}
.ll-caret {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.12em;
  background: var(--muted);
}
.ll-pass {
  font-size: 15px;
  font-weight: 600;
  color: var(--brand);
}
</style>
