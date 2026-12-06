<script setup lang="ts">
// Lecture 4 slide 10, option 1: the vitest run after the workflow rewrite, as a terminal.
// step 0: the Exercise 1 PollTimer tests, green, now running through TimedPoll on
//         WorkflowEngine.layerMemory
// step 1: two new tests the workflow makes possible (one execution per Poll, one key
//         per delivery)
// step 2: the summary, with the total time under a second
// Test names for the old file are the real ones from exercise/2-telemetry-solution's
// test/PollTimer.test.ts (Exercise 2's telemetry tests are left out to keep it short).
// The new file and the duration are a sketch: replace the duration once Exercise 3's
// solution exists and has been measured.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const oldTests = [
  "closes the Poll when the time limit passes",
  "delivers the final results to the sink when the Poll closes",
  "delivers nothing before the time limit passes",
  "fails with PollNotFound when the Poll doesn't exist",
  "retries a failing sink and delivers the results exactly once",
  "fails with ResultsDeliveryFailed when the sink never recovers"
]
const newTests = [
  "two starts for one Poll give one execution",
  "every delivery attempt carries the same Idempotency-Key"
]
</script>

<template>
  <div class="tr" :class="{ still: !live }">
    <div class="tr-bar mono">
      <span class="tr-dots"><i></i><i></i><i></i></span>
      <span class="tr-title">apps/workshop</span>
      <span class="tr-layers">TestApp + WorkflowEngine.layerMemory</span>
    </div>

    <div class="tr-body mono">
      <div class="tr-line tr-cmd">
        <span class="tr-prompt">$</span> pnpm --filter @workshop/app test
        PollTimer TimedPoll
      </div>

      <div class="tr-line tr-file">
        <span class="ok">✓</span> test/PollTimer.test.ts
        <span class="tr-count">(6 tests)</span>
        <span class="tr-note">Exercise 1, same logic</span>
      </div>
      <div v-for="t in oldTests" :key="t" class="tr-line tr-test">
        <span class="ok">✓</span> PollTimer <span class="tr-sep">›</span> {{
          t
        }}
      </div>

      <div class="tr-new" :class="{ shown: step >= 1 }">
        <div class="tr-line tr-file">
          <span class="ok">✓</span> test/TimedPoll.test.ts
          <span class="tr-count">(2 tests)</span>
          <span class="tr-note brand">new</span>
        </div>
        <div v-for="t in newTests" :key="t" class="tr-line tr-test">
          <span class="ok">✓</span> TimedPoll <span class="tr-sep">›</span> {{
            t
          }}
        </div>
      </div>

      <div class="tr-sum" :class="{ shown: step >= 2 }">
        <div class="tr-line">
          <span class="tr-k">Test Files</span>
          <span class="ok">2 passed</span> <span class="tr-dim">(2)</span>
        </div>
        <div class="tr-line">
          <span class="tr-k">Tests</span>
          <span class="ok">8 passed</span> <span class="tr-dim">(8)</span>
        </div>
        <div class="tr-line">
          <span class="tr-k">Duration</span>
          <span class="tr-dur">~0.6s</span>
          <span class="tr-dim"
          >no real waiting: TestClock steps the time limit</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tr {
  margin-top: 26px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.tr-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 36px;
  padding: 0 18px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  font-size: 13px;
  color: var(--subtle);
}
.tr-dots {
  display: inline-flex;
  gap: 6px;
}
.tr-dots i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--border-strong);
}
.tr-title {
  color: var(--muted);
}
.tr-layers {
  margin-left: auto;
  padding: 1px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--fg-2);
}
.tr-body {
  padding: 14px 22px 16px;
  font-size: 16px;
  line-height: 25px;
  color: var(--fg-2);
}
.tr-line {
  white-space: nowrap;
}
.tr-cmd {
  color: var(--fg);
  margin-bottom: 10px;
}
.tr-prompt {
  color: var(--subtle);
}
.tr-file {
  color: var(--fg);
}
.tr-test {
  padding-left: 22px;
  color: var(--muted);
}
.ok {
  color: var(--brand);
}
.tr-sep,
.tr-count,
.tr-dim {
  color: var(--subtle);
}
.tr-note {
  margin-left: 10px;
  padding: 0 8px;
  border: 1px solid var(--border-strong);
  border-radius: 5px;
  font-size: 12px;
  color: var(--muted);
}
.tr-note.brand {
  color: var(--brand);
  border-color: color-mix(in srgb, var(--brand) 40%, transparent);
}
.tr-new {
  margin-top: 10px;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.tr-new .tr-test {
  color: var(--fg-2);
}
.tr-sum {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--border-strong);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.tr-new.shown,
.tr-sum.shown {
  opacity: 1;
  transform: none;
}
.tr-k {
  display: inline-block;
  width: 120px;
  text-align: right;
  margin-right: 14px;
  color: var(--subtle);
}
.tr-dur {
  margin-right: 14px;
  padding: 0 8px;
  border: 1px solid var(--brand);
  border-radius: 5px;
  color: var(--brand);
  font-weight: 600;
}
.tr.still * {
  transition: none !important;
}
</style>
