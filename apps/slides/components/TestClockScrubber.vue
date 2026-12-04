<script setup lang="ts">
// TestClock as a media player's scrubber over the Presenter Token's lifetime. The test is the
// one pressing fast-forward: click 1 jumps 23 hours (a request still succeeds), click 2
// one more hour (the same key is refused). A log below records each request at its
// virtual time, and a counter shows how little real time passed.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const SPAN = 28 // hours shown on the track
const hours = computed(() => [0, 23, 24][Math.min(props.step, 2)]!)
const realMs = computed(() => [1, 2, 3][Math.min(props.step, 2)]!)
const pct = (h: number) => `${(h / SPAN) * 100}%`
const log = [
  {
    at: 0,
    time: "00:00",
    req: "createPresenterToken()",
    res: "201 Created",
    ok: true
  },
  { at: 1, time: "23:00", req: "activatePoll(7)", res: "200 OK", ok: true },
  {
    at: 2,
    time: "24:00",
    req: "closePoll(7)",
    res: "401 Unauthorized",
    ok: false
  }
]
const marks = [0, 6, 12, 18, 24]
</script>

<template>
  <div class="sc" :class="{ still: !live }">
    <div class="sc-player">
      <div class="sc-top">
        <div class="sc-now mono">
          <span>virtual time</span>
          <b>{{ String(hours).padStart(2, "0") }}:00:00</b>
        </div>
        <div class="sc-buttons">
          <span class="sc-btn mono" :class="{ on: step === 1 }"
          >▶▶ adjust("23 hours")</span>
          <span class="sc-btn mono" :class="{ on: step >= 2 }"
          >▶▶ adjust("1 hour")</span>
        </div>
      </div>

      <div class="sc-track">
        <div class="sc-life" :style="{ width: pct(24) }">
          <span class="mono">Presenter Token lifetime · 24 h</span>
        </div>
        <div class="sc-dead" :style="{ left: pct(24) }">
          <span class="mono">expired</span>
        </div>
        <div class="sc-head" :style="{ left: pct(hours) }"></div>
      </div>
      <div class="sc-marks mono">
        <span v-for="m in marks" :key="m" :style="{ left: pct(m) }">{{
            m
          }}h</span>
      </div>
    </div>

    <div class="sc-log">
      <div
        v-for="row in log"
        :key="row.time"
        class="sc-row mono"
        :class="{ shown: step >= row.at, bad: !row.ok }"
      >
        <span class="sc-t">{{ row.time }}</span>
        <span class="sc-req">{{ row.req }}</span>
        <span class="sc-res">{{ row.ok ? "✓" : "✕" }} {{ row.res }}</span>
      </div>
    </div>

    <div class="sc-foot mono">
      real time elapsed <b>{{ realMs }} ms</b>
    </div>
  </div>
</template>

<style scoped>
/* One colour per meaning on a neutral base: amber is virtual time (the TestClock),
   green is valid, red is refused. Everything else stays zinc. */
.sc {
  --time: #fbbf24;
  --ok: var(--brand);
  --bad: #f87171;
  margin-top: 20px;
}
.sc.still * {
  transition: none !important;
}
.sc-player {
  padding: 22px 28px 34px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.sc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}
.sc-now {
  display: flex;
  align-items: baseline;
  gap: 14px;
  color: var(--muted);
  font-size: 15px;
}
.sc-now b {
  font-size: 34px;
  font-weight: 600;
  color: var(--time);
}
.sc-buttons {
  display: flex;
  gap: 10px;
}
.sc-btn {
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 15px;
  color: var(--subtle);
  transition: all 0.3s ease;
}
.sc-btn.on {
  color: var(--time);
  border-color: color-mix(in srgb, var(--time) 55%, transparent);
  background: color-mix(in srgb, var(--time) 10%, transparent);
}
.sc-track {
  position: relative;
  height: 48px;
  border-radius: 10px;
  background: var(--bg);
  box-shadow: inset 0 0 0 1px var(--border);
}
.sc-life,
.sc-dead {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding-left: 18px;
  font-size: 17px;
}
/* The global .mono class mutes text; the bar labels take the bar's colour instead. */
.sc-life span,
.sc-dead span {
  color: inherit;
  font-size: inherit;
  letter-spacing: 0;
}
.sc-life {
  left: 0;
  border-radius: 10px 0 0 10px;
  background: color-mix(in srgb, var(--ok) 16%, transparent);
  color: var(--fg);
}
.sc-dead {
  right: 0;
  border-radius: 0 10px 10px 0;
  background: color-mix(in srgb, var(--bad) 12%, transparent);
  color: var(--bad);
}
.sc-head {
  position: absolute;
  top: -8px;
  bottom: -8px;
  width: 3px;
  margin-left: -1.5px;
  border-radius: 2px;
  background: var(--time);
  box-shadow: 0 0 12px color-mix(in srgb, var(--time) 70%, transparent);
  transition: left 1.4s cubic-bezier(0.6, 0, 0.2, 1);
}
.sc-marks {
  position: relative;
  height: 20px;
  margin-top: 12px;
}
.sc-marks span {
  position: absolute;
  transform: translateX(-50%);
  font-size: 13px;
  color: var(--subtle);
}
.sc-marks span:first-child {
  transform: none;
}
.sc-log {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 18px;
}
.sc-row {
  display: grid;
  grid-template-columns: 90px 1fr auto;
  align-items: center;
  padding: 9px 12px 9px 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  font-size: 17px;
  background: color-mix(in srgb, var(--card) 50%, transparent);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.4s ease 1.2s, transform 0.4s ease 1.2s;
}
.sc-row.shown {
  opacity: 1;
  transform: none;
}
.sc-t {
  color: var(--muted);
}
.sc-req {
  color: var(--fg);
}
.sc-res {
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 15px;
  color: var(--ok);
  background: color-mix(in srgb, var(--ok) 12%, transparent);
}
.sc-row.bad {
  border-color: color-mix(in srgb, var(--bad) 40%, transparent);
}
.sc-row.bad .sc-res {
  color: var(--bad);
  background: color-mix(in srgb, var(--bad) 12%, transparent);
}
.sc-foot {
  margin-top: 14px;
  text-align: right;
  font-size: 14px;
  color: var(--muted);
}
.sc-foot b {
  color: var(--fg);
}
</style>
