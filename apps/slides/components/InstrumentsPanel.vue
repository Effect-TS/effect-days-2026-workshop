<script setup lang="ts">
// Four metric instruments as dashboard widgets, all fed by one scripted fake run of the
// Timed Poll: polls start, wait, close and deliver, some deliveries time out and retry.
// Click 1 starts the run; print and export show its last frame. The histogram uses the
// boundaries of Telemetry.broadcastDuration, with the sink's timeout drawn at 1 s.
import { useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, ref, watch } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

// The run, in compressed seconds: a poll starts every 0.6 s and waits 2.2 s (the
// 60-second sleep); delivery follows the close. Poll 13 fails twice and gives up;
// polls 4, 9 and 17 time out once and succeed on the retry.
const POLLS = 24
const startAt = (i: number) => 0.3 + i * 0.6
const closeAt = (i: number) => startAt(i) + 2.2
const END = 14.45
const failed = new Set([13])
const retried = new Set([4, 9, 17])
const TIMEOUT_MS = 1004
const okMillis = [
  42,
  88,
  130,
  64,
  210,
  155,
  380,
  95,
  240,
  120,
  610,
  175,
  70,
  0,
  290,
  140,
  820,
  190,
  115,
  260
]

const boundaries = [5, 10, 25, 50, 100, 250, 500, 1000, 2500] as const
const bucketLabels = [
  "5",
  "10",
  "25",
  "50",
  "100",
  "250",
  "500",
  "1k",
  "2.5k",
  "+Inf"
]
const bucketOf = (ms: number) => {
  const i = boundaries.findIndex((b) => ms <= b)
  return i === -1 ? boundaries.length : i
}

const outcomes = ["ok", "retried", "failed"] as const
type Outcome = (typeof outcomes)[number]

const stateAt = (t: number) => {
  let started = 0
  let closed = 0
  let delivered = 0
  const buckets = Array.from({ length: boundaries.length + 1 }, () => 0)
  const freq: Record<Outcome, number> = { ok: 0, retried: 0, failed: 0 }
  for (let i = 0; i < POLLS; i++) {
    if (startAt(i) <= t) started++
    const c = closeAt(i)
    if (c > t) continue
    closed++
    const first = c + 0.15
    const second = c + 0.5
    if (failed.has(i)) {
      if (first <= t) buckets[bucketOf(TIMEOUT_MS)]++
      if (second <= t) {
        buckets[bucketOf(TIMEOUT_MS)]++
        freq.failed++
      }
    } else if (retried.has(i)) {
      if (first <= t) buckets[bucketOf(TIMEOUT_MS)]++
      if (second <= t) {
        buckets[bucketOf(okMillis[i])]++
        freq.retried++
        delivered++
      }
    } else if (first <= t) {
      buckets[bucketOf(okMillis[i])]++
      freq.ok++
      delivered++
    }
  }
  return {
    started,
    closed,
    delivered,
    waiting: started - closed,
    buckets,
    freq
  }
}

const time = ref(live ? 0 : END)
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => clearInterval(timer)
const run = () => {
  const origin = performance.now()
  timer = setInterval(() => {
    time.value = Math.min(END, (performance.now() - origin) / 1000)
    if (time.value >= END) stop()
  }, 50)
}
watch(
  () => props.step,
  (step) => {
    if (!live) return
    stop()
    if (step >= 1) run()
    else time.value = 0
  },
  { immediate: true }
)
onBeforeUnmount(stop)

const state = computed(() => stateAt(time.value))

const digits = (n: number) => String(n).padStart(3, "0").split("").map(Number)
const counters = computed(() => [
  { label: "started", value: state.value.started },
  { label: "closed", value: state.value.closed },
  { label: "delivered", value: state.value.delivered }
])

// Gauge dial: 0 to 8 across a half circle.
const GAUGE_MAX = 8
const needle = computed(
  () => -90 + (Math.min(state.value.waiting, GAUGE_MAX) / GAUGE_MAX) * 180
)
const tickAt = (v: number, r: number) => {
  const a = Math.PI - (v / GAUGE_MAX) * Math.PI
  return { x: 110 + r * Math.cos(a), y: 112 - r * Math.sin(a) }
}

// 0 and 8 sit under the dial's ends, 4 above its top, clear of the needle.
const dialLabels = [
  { v: 0, x: 30, y: 130 },
  { v: 4, x: 110, y: 20 },
  { v: 8, x: 190, y: 130 }
]

const HIST_MAX = 10
const TIMEOUT_AFTER = boundaries.indexOf(1000)

const outcomeColor: Record<Outcome, string> = {
  ok: "var(--brand)",
  retried: "#fbbf24",
  failed: "#f87171"
}
const tally = (n: number) => ({
  groups: Math.floor(n / 5),
  rest: n % 5
})
</script>

<template>
  <div class="ip" :class="{ still: !live }">
    <section class="ip-card">
      <header class="ip-head">
        <code>Metric.counter</code>
        <span class="ip-hint mono">incremental: true</span>
      </header>
      <p class="ip-q">How many timed polls started, closed, delivered?</p>
      <div class="ip-odos">
        <div v-for="c in counters" :key="c.label" class="ip-odo">
          <div class="ip-odo-digits mono">
            <span v-for="(d, i) in digits(c.value)" :key="i" class="ip-digit">
              <span
                class="ip-digit-roll"
                :style="{ transform: `translateY(${-d * 10}%)` }"
              >
                <span v-for="n in 10" :key="n">{{ n - 1 }}</span>
              </span>
            </span>
          </div>
          <span class="ip-odo-label mono">{{ c.label }}</span>
        </div>
      </div>
    </section>

    <section class="ip-card">
      <header class="ip-head">
        <code>Metric.gauge</code>
        <span class="ip-hint mono">Metric.modify(gauge, ±1)</span>
      </header>
      <p class="ip-q">How many timers are waiting right now?</p>
      <div class="ip-gauge">
        <svg width="220" height="132" viewBox="0 0 220 132" aria-hidden="true">
          <path class="ip-dial" d="M 30 112 A 80 80 0 0 1 190 112" />
          <line
            v-for="v in GAUGE_MAX + 1"
            :key="v"
            class="ip-dial-tick"
            :x1="tickAt(v - 1, 80).x"
            :y1="tickAt(v - 1, 80).y"
            :x2="tickAt(v - 1, 70).x"
            :y2="tickAt(v - 1, 70).y"
          />
          <text
            v-for="l in dialLabels"
            :key="l.v"
            class="ip-dial-label"
            :x="l.x"
            :y="l.y"
            text-anchor="middle"
          >
            {{ l.v }}
          </text>
          <g class="ip-needle" :style="{ transform: `rotate(${needle}deg)` }">
            <line x1="110" y1="112" x2="110" y2="48" />
          </g>
          <circle class="ip-hub" cx="110" cy="112" r="6" />
        </svg>
        <div class="ip-gauge-read">
          <b class="mono">{{ state.waiting }}</b>
          <span class="mono">waiting</span>
        </div>
      </div>
    </section>

    <section class="ip-card">
      <header class="ip-head">
        <code>Metric.histogram</code>
        <span class="ip-hint mono">boundaries, in ms</span>
      </header>
      <p class="ip-q">
        How long does delivery take, against the sink's timeout?
      </p>
      <div class="ip-hist">
        <div
          v-for="(n, i) in state.buckets"
          :key="i"
          class="ip-bucket"
          :class="{ late: i > TIMEOUT_AFTER }"
        >
          <div class="ip-bar-slot">
            <div
              class="ip-bar"
              :style="{ height: `${(n / HIST_MAX) * 100}%` }"
            >
            </div>
          </div>
          <span class="ip-bucket-label mono">{{ bucketLabels[i] }}</span>
          <i v-if="i === TIMEOUT_AFTER" class="ip-timeout">
            <span class="mono">timeout 1 s</span>
          </i>
        </div>
      </div>
    </section>

    <section class="ip-card">
      <header class="ip-head">
        <code>Metric.frequency</code>
        <span class="ip-hint mono">preregisteredWords</span>
      </header>
      <p class="ip-q">Which outcomes do we see?</p>
      <div class="ip-freq">
        <div v-for="o in outcomes" :key="o" class="ip-freq-row">
          <span class="ip-word mono" :style="{ color: outcomeColor[o] }">{{
            o
          }}</span>
          <span class="ip-tally" :style="{ color: outcomeColor[o] }">
            <span
              v-for="g in tally(state.freq[o]).groups"
              :key="`g${g}`"
              class="ip-five"
            >
              <i></i><i></i><i></i><i></i><b></b>
            </span>
            <span class="ip-rest">
              <i v-for="r in tally(state.freq[o]).rest" :key="`r${r}`"></i>
            </span>
          </span>
          <span class="ip-freq-n mono">{{ state.freq[o] }}</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.ip {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 36px;
}
.ip.still * {
  transition: none !important;
}
.ip-card {
  display: flex;
  flex-direction: column;
  height: 214px;
  padding: 14px 20px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.ip-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.ip-head code {
  padding: 0 !important;
  background: transparent !important;
  font-size: 17px !important;
  font-weight: 600;
  color: var(--brand) !important;
}
.ip-hint {
  font-size: 12px;
  color: var(--subtle);
}
.frame .ip-q {
  margin-top: 4px;
  font-size: 17px;
  line-height: 1.3;
  color: var(--fg-2);
}

/* Counter: odometers */
.ip-odos {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-around;
}
.ip-odo {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.ip-odo-digits {
  display: flex;
  gap: 3px;
  padding: 4px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: #0b0b0c;
}
.ip-digit {
  position: relative;
  width: 30px;
  height: 44px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--muted-surface);
}
.ip-digit-roll {
  position: absolute;
  inset: 0 0 auto;
  display: flex;
  flex-direction: column;
  transition: transform 0.45s cubic-bezier(0.65, 0, 0.35, 1);
}
.ip-digit-roll span {
  height: 44px;
  display: grid;
  place-items: center;
  font-size: 28px;
  font-weight: 700;
  color: var(--fg);
}
.ip-odo-label {
  font-size: 13px;
  color: var(--muted);
}

/* Gauge: needle */
.ip-gauge {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 28px;
}
.ip-dial {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 8;
  stroke-linecap: round;
}
.ip-dial-tick {
  stroke: var(--subtle);
  stroke-width: 2;
}
.ip-dial-label {
  font-family: "JetBrains Mono", monospace;
  font-size: 13px;
  fill: var(--subtle);
}
.ip-needle {
  transform-origin: 110px 112px;
  transition: transform 0.5s cubic-bezier(0.34, 1.4, 0.64, 1);
}
.ip-needle line {
  stroke: #60a5fa;
  stroke-width: 4;
  stroke-linecap: round;
}
.ip-hub {
  fill: #60a5fa;
}
.ip-gauge-read {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding-bottom: 10px;
}
.ip-gauge-read b {
  font-size: 44px;
  line-height: 1;
  color: #60a5fa;
}
.ip-gauge-read span {
  font-size: 13px;
  color: var(--muted);
}

/* Histogram: filling bars */
.ip-hist {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 6px;
  padding-top: 18px;
}
.ip-bucket {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.ip-bar-slot {
  flex: 1;
  display: flex;
  align-items: flex-end;
  border-bottom: 1px solid var(--border-strong);
}
.ip-bar {
  width: 100%;
  border-radius: 4px 4px 0 0;
  background: var(--brand);
  transition: height 0.4s ease;
}
.ip-bucket.late .ip-bar {
  background: #f87171;
}
.ip-bucket-label {
  margin-top: 4px;
  text-align: center;
  font-size: 11px;
  color: var(--subtle);
}
/* Starts below the bucket tops' padding, so it stays clear of the question. */
.ip-timeout {
  position: absolute;
  top: 8px;
  bottom: 18px;
  right: -4px;
  border-right: 2px dashed #f87171;
}
.ip-timeout span {
  position: absolute;
  top: 0;
  right: 6px;
  white-space: nowrap;
  font-size: 11px;
  font-style: normal;
  color: #f87171;
}

/* Frequency: tally */
.ip-freq {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
}
.ip-freq-row {
  display: grid;
  grid-template-columns: 80px 1fr 40px;
  align-items: center;
}
.ip-word {
  font-size: 16px;
  font-weight: 600;
}
.ip-tally {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 26px;
}
.ip-five,
.ip-rest {
  position: relative;
  display: flex;
  gap: 5px;
  height: 26px;
}
.ip-five i,
.ip-rest i {
  width: 3px;
  height: 26px;
  border-radius: 2px;
  background: currentColor;
}
.ip-five b {
  position: absolute;
  left: -4px;
  right: -4px;
  top: 11px;
  height: 3px;
  border-radius: 2px;
  background: currentColor;
  transform: rotate(-28deg);
}
.ip-freq-n {
  text-align: right;
  font-size: 18px;
  font-weight: 700;
  color: var(--fg);
}
</style>
