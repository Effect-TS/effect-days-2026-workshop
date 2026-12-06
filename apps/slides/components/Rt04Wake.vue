<script setup lang="ts">
// Lecture 5, slide 4: the same eviction twice, once without an alarm and once
// with one. Each lane is a process track above a storage track on one time
// axis (0 to 20 s), as in Lecture 4's slide 7 strips.
// 0: no-alarm lane: the run waits on TimeLimit, the row is in storage
// 1: the eviction cuts the process at 5 s; "nothing runs" sweeps across
// 2: the alarm lane slides in, already cut at 5 s
// 3: the alarm fires at 10.5 s; replay, close, snapshot and deliver follow
// The blocks after the alarm are not to scale.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// Print and export show the last step.
const s = computed(() => (live ? props.step : 3))

// Seconds to a percentage of the track.
const at = (sec: number) => `${(sec / 20) * 100}%`
const ticks = [0, 5, 10, 15, 20]
const resumed = ["replay", "close", "snapshot", "deliver"]

const lanes = [
  { key: "none", title: "No alarm", alarm: false },
  { key: "alarm", title: "With an alarm", alarm: true }
] as const

const shown = (alarm: boolean) => !alarm || s.value >= 2
const evicted = (alarm: boolean) => (alarm ? s.value >= 2 : s.value >= 1)
const woken = computed(() => s.value >= 3)
</script>

<template>
  <div class="wk" :class="{ still: !live }">
    <div class="wk-axis">
      <div class="wk-axis-track">
        <span
          v-for="t in ticks"
          :key="t"
          class="wk-tick"
          :class="{ evict: t === 5, due: t === 10 }"
          :style="{ left: at(t) }"
        >{{ t }} s</span>
      </div>
    </div>

    <div
      v-for="lane in lanes"
      :key="lane.key"
      class="wk-lane"
      :class="{
        shown: shown(lane.alarm),
        evicted: evicted(lane.alarm),
        woken: lane.alarm && woken
      }"
    >
      <div class="wk-label">{{ lane.title }}</div>

      <div class="wk-tracks">
        <div class="wk-row">
          <span class="wk-row-name">process</span>
          <div class="wk-track">
            <div class="wk-run" :style="{ left: at(0), width: at(5) }">
              activate · wait
            </div>
            <div class="wk-cut" :style="{ left: at(5) }">
              <span>evicted</span>
            </div>
            <div
              class="wk-idle"
              :style="lane.alarm
              ? { left: at(5), width: at(5.5) }
              : { left: at(5), right: '0' }"
            >
              <span v-if="!lane.alarm">nothing runs</span>
            </div>
            <div
              v-if="lane.alarm"
              class="wk-resumed"
              :style="{ left: at(10.5), right: '0' }"
            >
              <span
                v-for="(r, i) in resumed"
                :key="r"
                :style="{ transitionDelay: woken ? `${0.35 + i * 0.18}s` : '0s' }"
              >{{ r }}</span>
            </div>
          </div>
        </div>

        <div class="wk-row">
          <span class="wk-row-name">storage</span>
          <div class="wk-track shelf">
            <div class="wk-row-chip" :style="{ left: at(0.4) }">
              <code>TimeLimit</code> · deliver_at 10 s
            </div>
            <div class="wk-due" :style="{ left: at(10) }"></div>
            <div
              v-if="lane.alarm"
              class="wk-alarm"
              :style="{ left: at(10.5) }"
            >
              alarm
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wk {
  --label-w: 170px;
  --name-w: 70px;
  --bad: #f87171;
  --amber: #fbbf24;
  --one: #60a5fa;
  margin-top: 30px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.wk.still *,
.wk.still *::after {
  transition: none !important;
  animation: none !important;
}

/* Axis, aligned with the tracks */
.wk-axis {
  padding: 0 21px 0 calc(var(--label-w) + var(--name-w) + 32px);
}
.wk-axis-track {
  position: relative;
  height: 18px;
}
.wk-tick {
  position: absolute;
  transform: translateX(-50%);
  font-family: "JetBrains Mono", monospace;
  font-size: 13px;
  white-space: nowrap;
  color: var(--subtle);
}
.wk-tick.evict {
  color: var(--bad);
}
.wk-tick.due {
  color: var(--amber);
}

/* Lanes */
.wk-lane {
  display: grid;
  grid-template-columns: var(--label-w) 1fr;
  gap: 22px;
  align-items: center;
  padding: 30px 20px 30px 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 0.5s ease, transform 0.5s ease;
}
.wk-lane.shown {
  opacity: 1;
  transform: none;
}
.wk-label {
  padding-left: 22px;
  font-size: 20px;
  font-weight: 600;
  color: var(--fg);
}
.wk-tracks {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.wk-row {
  display: grid;
  grid-template-columns: var(--name-w) 1fr;
  gap: 10px;
  align-items: center;
}
.wk-row-name {
  text-align: right;
  font-family: "JetBrains Mono", monospace;
  font-size: 13px;
  color: var(--subtle);
}
.wk-track {
  position: relative;
  height: 54px;
  border: 1px dashed var(--border-strong);
  border-radius: 8px;
}
.wk-track.shelf {
  border-style: solid;
  background: color-mix(in srgb, var(--muted-surface) 60%, transparent);
}

/* The first run: dims once the process is cut */
.wk-run {
  position: absolute;
  top: 6px;
  bottom: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--one) 60%, transparent);
  background: color-mix(in srgb, var(--one) 22%, transparent);
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  color: var(--fg);
  transition: opacity 0.5s ease 0.2s;
}
.evicted .wk-run {
  opacity: 0.35;
}

/* The eviction: the line drops in from the top */
.wk-cut {
  position: absolute;
  top: -10px;
  bottom: -10px;
  width: 2px;
  background: var(--bad);
  transform: scaleY(0);
  transform-origin: top;
  transition: transform 0.35s ease-in;
}
.wk-cut span {
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  padding: 0 6px;
  border-radius: 4px;
  background: var(--bad);
  font-family: "JetBrains Mono", monospace;
  font-size: 12px;
  font-weight: 600;
  color: #18181b;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.3s ease 0.25s;
}
.evicted .wk-cut {
  transform: scaleY(1);
}
.evicted .wk-cut span {
  opacity: 1;
}

/* After the cut: the empty process sweeps left to right */
.wk-idle {
  position: absolute;
  top: 6px;
  bottom: 6px;
  margin-left: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: repeating-linear-gradient(
    -45deg,
    transparent 0 6px,
    color-mix(in srgb, var(--fg) 7%, transparent) 6px 12px
  );
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  color: var(--muted);
  clip-path: inset(0 100% 0 0);
  transition: clip-path 1.1s ease-out 0.35s;
}
.evicted .wk-idle {
  clip-path: inset(0 0 0 0);
}

/* The storage row and the due line */
.wk-row-chip {
  position: absolute;
  top: 8px;
  bottom: 8px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--amber) 65%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--amber) 12%, transparent);
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  color: var(--fg);
  white-space: nowrap;
}
.wk-due {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 2px dashed color-mix(in srgb, var(--amber) 70%, transparent);
}

/* The alarm pops in on the storage row, with a pulse */
.wk-alarm {
  position: absolute;
  top: 50%;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--amber);
  font-family: "JetBrains Mono", monospace;
  font-size: 13px;
  font-weight: 700;
  color: #18181b;
  transform: translate(-50%, -50%) scale(0);
  transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.wk-alarm::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 999px;
  border: 2px solid var(--amber);
  opacity: 0;
}
.woken .wk-alarm {
  transform: translate(-50%, -50%) scale(1);
}
.woken .wk-alarm::after {
  animation: wk-pulse 1.4s ease-out 0.3s 2;
}
@keyframes wk-pulse {
  0% {
    transform: scale(1);
    opacity: 0.8;
  }
  100% {
    transform: scale(1.9);
    opacity: 0;
  }
}

/* The resumed run: one block after another */
.wk-resumed {
  position: absolute;
  top: 6px;
  bottom: 6px;
  display: flex;
  gap: 6px;
  padding: 0 4px;
}
.wk-resumed span {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
  border: 1px solid color-mix(in srgb, var(--brand) 60%, transparent);
  background: color-mix(in srgb, var(--brand) 22%, transparent);
  font-family: "JetBrains Mono", monospace;
  font-size: 13px;
  color: var(--fg);
  opacity: 0;
  transform: translateX(-10px);
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.woken .wk-resumed span {
  opacity: 1;
  transform: none;
}
</style>
