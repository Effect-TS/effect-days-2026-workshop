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
.sc {
  margin-top: 20px;
}
.sc.still * {
  transition: none !important;
}
.sc-player {
  padding: 22px 28px 40px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.sc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 26px;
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
  color: #fbbf24;
  font-weight: 600;
}
.sc-buttons {
  display: flex;
  gap: 10px;
}
.sc-btn {
  padding: 8px 14px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  font-size: 15px;
  color: var(--subtle);
  transition: all 0.3s ease;
}
.sc-btn.on {
  color: var(--bg);
  background: #fbbf24;
  border-color: #fbbf24;
  font-weight: 600;
}
.sc-track {
  position: relative;
  height: 44px;
  border-radius: 8px;
  background: var(--border);
}
.sc-life,
.sc-dead {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  padding-left: 16px;
  font-size: 18px;
  font-weight: 600;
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
  border-radius: 8px 0 0 8px;
  background: color-mix(in srgb, var(--brand) 85%, transparent);
  color: #022c22;
}
.sc-dead {
  right: 0;
  border-radius: 0 8px 8px 0;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, #f87171 22%, transparent) 0 8px,
    transparent 8px 16px
  );
  color: #fca5a5;
}
.sc-head {
  position: absolute;
  top: -10px;
  bottom: -10px;
  width: 4px;
  margin-left: -2px;
  border-radius: 2px;
  background: #fbbf24;
  box-shadow: 0 0 16px #fbbf24;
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
  margin-top: 20px;
}
.sc-row {
  display: grid;
  grid-template-columns: 90px 1fr auto;
  align-items: center;
  padding: 10px 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  font-size: 17px;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.4s ease 1.2s, transform 0.4s ease 1.2s;
}
.sc-row.shown {
  opacity: 1;
  transform: none;
}
.sc-t {
  color: #fbbf24;
}
.sc-req {
  color: var(--fg-2);
}
.sc-res {
  color: var(--brand);
}
.sc-row.bad {
  border-color: color-mix(in srgb, #f87171 45%, transparent);
}
.sc-row.bad .sc-res {
  color: #f87171;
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
