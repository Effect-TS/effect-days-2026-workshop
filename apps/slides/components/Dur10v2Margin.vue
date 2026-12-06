<script setup lang="ts">
// Lecture 4 slide 10, option 2: notes in the margin beside the test file. The page's
// magic-move code block holds the file (test body on top, TestLayer under it); this
// component sits to its right and brackets the two regions, line for line.
// step 0: the Exercise 1 file as it is. Brackets: "test body", "layers".
// step 1: the workflow version. The body gains one line (wait until the run has
//         suspended on its durable sleep, then move the TestClock); the layers gain the
//         workflow and its engine. Both brackets grow to fit and name the change.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const s = computed(() => (live ? props.step : 1))

const LINE = 21.25
const TOP = 15
const at = (line: number) => TOP + line * LINE

const bodyLines = computed(() => (s.value >= 1 ? 15 : 14))
const body = computed(() => ({ top: at(0), height: bodyLines.value * LINE }))
const layers = computed(() => ({
  top: at(bodyLines.value + 1),
  height: (s.value >= 1 ? 8 : 7) * LINE
}))
</script>

<template>
  <div class="mg" :class="{ still: !live }">
    <div
      class="mg-region"
      :class="{ changed: s >= 1 }"
      :style="{ top: `${body.top}px`, height: `${body.height}px` }"
    >
      <div class="mg-bracket" />
      <div class="mg-note">
        <div class="mg-label mono">Test body</div>
        <div class="mg-swap">
          <span class="mg-state" :class="{ shown: s === 0 }"
          >Exercise 1, as written</span>
          <span class="mg-state brand" :class="{ shown: s >= 1 }"
          >+1 line: wait for the sleep</span>
        </div>
      </div>
    </div>

    <div
      class="mg-region"
      :class="{ changed: s >= 1 }"
      :style="{ top: `${layers.top}px`, height: `${layers.height}px` }"
    >
      <div class="mg-bracket" />
      <div class="mg-note">
        <div class="mg-label mono">Layers</div>
        <div class="mg-swap">
          <span class="mg-state" :class="{ shown: s === 0 }"
          >real services, edges swapped</span>
          <span class="mg-state brand" :class="{ shown: s >= 1 }"
          >2 lines: the workflow and its engine</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mg {
  position: relative;
  height: 100%;
}
.mg-region {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  gap: 18px;
  transition: top 0.5s ease, height 0.5s ease;
}
.mg-bracket {
  flex: none;
  width: 12px;
  border: 1.5px solid var(--border-strong);
  border-left: 0;
  border-radius: 0 6px 6px 0;
  transition: border-color 0.4s ease;
}
.mg-region.changed .mg-bracket {
  border-color: var(--brand);
}
.mg-note {
  flex: 1;
  min-width: 0;
  padding-top: 2px;
}
.mg-label {
  font-size: 13px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--subtle);
}
.mg-swap {
  position: relative;
  height: 30px;
  margin-top: 4px;
}
.mg-state {
  position: absolute;
  left: 0;
  top: 0;
  font-size: 21px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--fg);
  white-space: nowrap;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.mg-state.brand {
  color: var(--brand);
}
.mg-state.shown {
  opacity: 1;
  transform: none;
}
.still * {
  transition: none !important;
}
</style>
