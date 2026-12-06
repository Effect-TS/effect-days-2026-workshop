<script setup lang="ts">
// Lecture 4, slide 2, option 3: options 1 and 2 combined. Two Durable Object instances
// side by side, each holding the same PollTimer.ts (real line numbers from the
// Exercise 2 solution) with a "you are here" marker for the run's fiber.
// step 0: instance 1, the run has activated the Poll · 1: it is sleeping
// 2: state.abort(): the marker vanishes, the code stays
// 3: the next request builds instance 2: same code, no marker
// 4–6: the Poll is started again: one click per line, 77, 79, then 80, from the top,
// with a tick on each line the run has finished; 6 also names the missing thing
// Every position is fixed, so nothing is measured.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const LINE = 25

const lines: ReadonlyArray<{ readonly no: number; readonly t: string }> = [
  { no: 73, t: "const steps = Effect.fnUntraced(function*(input) {" },
  { no: 77, t: "  yield* Telemetry.count(Telemetry.timedPollsStarted)" },
  { no: 79, t: "  yield* room.activatePoll(input.pollId)" },
  { no: 80, t: "  yield* Effect.sleep(input.duration)" },
  { no: 81, t: "  yield* room.closePoll(input.pollId)" },
  { no: 83, t: "  const snapshot = yield* room.getResults(input.pollId)" },
  { no: 84, t: "  yield* deliver(snapshot)" },
  { no: 86, t: "  yield* Telemetry.count(Telemetry.timedPollsClosed)" },
  { no: 87, t: "  return snapshot" },
  { no: 88, t: "})" }
]
const topOf = (no: number) => 10 + LINE * lines.findIndex((l) => l.no === no)

// A small TypeScript tokenizer: each token gets the colour Shiki's vitesse-dark theme
// gives it in the deck's code blocks.
type Tok = { readonly t: string; readonly c?: string }
const STORAGE = new Set(["const", "function"])
const KEYWORD = new Set(["yield", "return"])
const TOKEN = /(\s+)|("[^"]*")|(\d+)|([A-Za-z_$][\w$]*)|(=>)|([^\s\w$])/g
function tokens(text: string): ReadonlyArray<Tok> {
  const out: Array<Tok> = []
  for (const m of text.matchAll(TOKEN)) {
    const [t, space, str, num, id] = m
    const i = m.index!
    const next = text.slice(i + t.length).trimStart()[0]
    const prev = text.slice(0, i).trimEnd().slice(-1)
    out.push(
      space ?
        { t }
        : str ?
        { t, c: "str" }
        : num ?
        { t, c: "num" }
        : id
        ? {
          t,
          c: STORAGE.has(t) ?
            "sto"
            : KEYWORD.has(t) ?
            "kw"
            : next === "(" ?
            "fn"
            : prev === "." ?
            "prop"
            : /^[A-Z]/.test(t) && next !== "." ?
            "type"
            : "var"
        }
        : t === "*" && out.at(-1)?.c && ["sto", "kw"].includes(out.at(-1)!.c!)
        ? { t, c: out.at(-1)!.c! }
        : { t, c: t === "=>" ? "sto" : "punct" }
    )
  }
  return out
}
const tokenized = lines.map((l) => tokens(l.t))

// Instance 1's marker: activate, then the sleep. It fades out in place at the eviction.
const aLine = computed(() => (props.step <= 0 ? 79 : 80))
const aGone = computed(() => props.step >= 2)
const aStatus = computed(() =>
  props.step <= 0
    ? { k: "fiber", v: "line 79 · activating the Poll" }
    : props.step === 1
    ? { k: "fiber", v: "line 80 · sleeping · 6 s left" }
    : { k: "fiber", v: "gone with the instance", bad: true }
)

// Instance 2's marker steps from the top, one click per line: 77, 79, then 80.
// Hidden before the restart, it waits on 77 so it fades in where the run starts.
const bLine = computed(() => props.step <= 4 ? 77 : props.step === 5 ? 79 : 80)
const bStatus = computed(() =>
  props.step <= 3
    ? { k: "fiber", v: "none · nothing calls run", bad: true }
    : props.step === 4
    ? { k: "fiber", v: "line 77 · counted as started again" }
    : props.step === 5
    ? { k: "fiber", v: "line 79 · activating the Poll again" }
    : { k: "fiber", v: "line 80 · sleeping · 10 s left" }
)

// Lines a run has finished: instance 1's before the eviction, instance 2's again.
const aDone = (no: number) => (props.step <= 0 ? [77] : [77, 79]).includes(no)
const bDone = (no: number) => props.step >= 4 && no >= 77 && no < bLine.value
</script>

<template>
  <div class="rr" :class="{ still: !live }">
    <!-- Instance 1 -->
    <section class="rr-box" :class="{ dead: step >= 2 }">
      <header class="rr-head mono">
        <span class="rr-name">Durable Object · instance 1</span>
        <span class="rr-chip" :class="step >= 2 ? 'bad' : 'brand'">{{
          step >= 2 ? "state.abort()" : "running"
        }}</span>
      </header>
      <div class="rr-code mono">
        <div class="rr-file">
          <span>PollTimer.ts</span>
          <span class="rr-deployed" :class="{ shown: step >= 2 }">
            still deployed
          </span>
        </div>
        <div class="rr-lines">
          <div
            class="rr-marker"
            :class="{ gone: aGone }"
            :style="{ transform: `translateY(${topOf(aLine)}px)` }"
          >
            <span class="rr-arrow">▶</span>
          </div>
          <div
            v-for="(line, i) in lines"
            :key="line.no"
            class="rr-line"
            :class="{ here: !aGone && line.no === aLine, dim: aGone }"
            :style="{ top: `${topOf(line.no)}px` }"
          >
            <span v-if="aDone(line.no)" class="rr-tick">✓</span>
            <span class="rr-no">{{ line.no }}</span>
            <span><span
                v-for="(tok, n) in tokenized[i]"
                :key="n"
                :class="tok.c && `t-${tok.c}`"
              >{{ tok.t }}</span></span>
          </div>
        </div>
      </div>
      <div class="rr-status mono">
        <span class="rr-k">{{ aStatus.k }}</span>
        <span class="rr-v" :class="{ bad: aStatus.bad }">{{ aStatus.v }}</span>
      </div>
    </section>

    <div class="rr-hop mono" :class="{ shown: step >= 3 }">
      <span>next<br>request</span>
      <svg viewBox="0 0 64 16" width="64" height="16" aria-hidden="true">
        <line x1="0" y1="8" x2="56" y2="8" />
        <polyline points="48,2 58,8 48,14" />
      </svg>
    </div>

    <!-- Instance 2 -->
    <section class="rr-box rr-b" :class="{ shown: step >= 3 }">
      <header class="rr-head mono">
        <span class="rr-name">Durable Object · instance 2</span>
        <span class="rr-chip" :class="step >= 4 ? 'warn' : 'muted'">{{
          step >= 4 ? "started again" : "fresh"
        }}</span>
      </header>
      <div class="rr-code mono">
        <div class="rr-file">
          <span>PollTimer.ts</span>
          <span class="rr-same">same code</span>
        </div>
        <div class="rr-lines">
          <div
            class="rr-marker warn"
            :class="{ gone: step < 4 }"
            :style="{ transform: `translateY(${topOf(bLine)}px)` }"
          >
            <span class="rr-arrow">▶</span>
          </div>
          <div
            v-for="(line, i) in lines"
            :key="line.no"
            class="rr-line"
            :class="{ here: step >= 4 && line.no === bLine }"
            :style="{ top: `${topOf(line.no)}px` }"
          >
            <span v-if="bDone(line.no)" class="rr-tick warn">✓</span>
            <span class="rr-no">{{ line.no }}</span>
            <span><span
                v-for="(tok, n) in tokenized[i]"
                :key="n"
                :class="tok.c && `t-${tok.c}`"
              >{{ tok.t }}</span></span>
          </div>
        </div>
      </div>
      <div class="rr-status mono">
        <span class="rr-k">{{ bStatus.k }}</span>
        <span
          class="rr-v"
          :class="{ bad: bStatus.bad, warn: !bStatus.bad }"
        >{{ bStatus.v }}</span>
      </div>
    </section>

    <!-- Storage outlives every instance; the run's progress was never in it. -->
    <div class="rr-wire" style="left: 260px"></div>
    <div
      class="rr-wire b"
      :class="{ shown: step >= 3 }"
      style="left: 876px"
    >
    </div>
    <div class="rr-db mono">
      <div class="rr-db-name">
        <span>SQLite</span>
        <b>polls</b>
      </div>
      <span class="rr-th">id</span>
      <span class="rr-th">question</span>
      <span class="rr-th">status</span>
      <span class="rr-th rr-ghost" :class="{ shown: step >= 6 }">
        <span class="rr-ghost-v">steps finished</span>
      </span>
      <span class="rr-td">42</span>
      <span class="rr-td">Will this Poll close on time?</span>
      <span class="rr-td" :class="{ stuck: step >= 3 }">active</span>
      <span class="rr-td rr-ghost" :class="{ shown: step >= 6 }"><span
          class="rr-ghost-v"
        >—</span></span>
    </div>
  </div>
</template>

<style scoped>
.rr {
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
  --warn: #fbbf24;
  --bad: #f87171;
  position: relative;
  width: 1136px;
  height: 470px;
  display: grid;
  grid-template-columns: 520px 1fr 520px;
  grid-template-rows: 372px 1fr;
  row-gap: 18px;
}
.rr.still * {
  transition: none !important;
}

/* Instance boxes */
.rr-box {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
  transition: border-color 0.5s ease, opacity 0.5s ease, transform 0.5s ease;
}
.rr-box.dead {
  border-color: color-mix(in srgb, var(--bad) 55%, transparent);
}
.rr-b {
  opacity: 0;
  transform: translateX(-12px);
}
.rr-b.shown {
  opacity: 1;
  transform: none;
}
.rr-head {
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px 0 18px;
  border-bottom: 1px solid var(--border);
}
.rr-name {
  font-size: 12.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--fg-2);
}
.rr-chip {
  padding: 0 10px;
  height: 22px;
  font-size: 12px;
  line-height: 20px;
  border-radius: 999px;
  border: 1px solid currentColor;
  white-space: nowrap;
}
.rr-chip.brand {
  color: var(--brand);
}
.rr-chip.bad {
  color: var(--bad);
}
.rr-chip.warn {
  color: var(--warn);
}
.rr-chip.muted {
  color: var(--muted);
}

/* Code */
.rr-code {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.rr-file {
  display: flex;
  justify-content: space-between;
  padding: 10px 16px 0 18px;
  font-size: 11.5px;
  letter-spacing: 0.04em;
  color: var(--subtle);
}
.rr-deployed {
  color: var(--fg-2);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.rr-deployed.shown {
  opacity: 1;
}
.rr-same {
  color: var(--brand);
}
.rr-lines {
  position: relative;
  flex: 1;
}
.rr-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 25px;
  display: flex;
  align-items: center;
  white-space: pre;
  font-size: 13px;
  letter-spacing: 0;
  transition: opacity 0.4s ease;
}
.rr-line.dim {
  opacity: 0.4;
}
.rr-no {
  flex-shrink: 0;
  width: 44px;
  padding-right: 12px;
  text-align: right;
  font-size: 11px;
  color: color-mix(in srgb, var(--subtle) 70%, transparent);
}
.rr-line.here .rr-no {
  color: var(--fg);
}

/* The marker: a band behind the line and an arrow in the gutter. */
.rr-marker {
  --tone: var(--brand);
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 25px;
  background: color-mix(in srgb, var(--tone) 12%, transparent);
  border-top: 1px solid color-mix(in srgb, var(--tone) 45%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--tone) 45%, transparent);
  transition: transform 0.6s var(--ease), opacity 0.6s ease;
}
.rr-marker.warn {
  --tone: var(--warn);
}
.rr-marker.gone {
  opacity: 0;
}
.rr-arrow {
  position: absolute;
  left: 6px;
  top: 0;
  line-height: 24px;
  font-size: 10px;
  color: var(--tone);
}

/* Status row: what the fiber knows */
.rr-status {
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px;
  border-top: 1px solid var(--border);
  font-size: 13.5px;
}
.rr-k {
  color: var(--subtle);
}
.rr-v {
  color: var(--fg);
}
.rr-v.bad {
  color: var(--bad);
}
.rr-v.warn {
  color: var(--warn);
}

/* The hop between instances */
.rr-hop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 12px;
  line-height: 1.3;
  text-align: center;
  color: var(--muted);
  opacity: 0;
  transition: opacity 0.5s ease;
}
.rr-hop.shown {
  opacity: 1;
}
.rr-hop svg {
  stroke: var(--muted);
  stroke-width: 1.5;
  fill: none;
}

/* Storage: the polls table, under both instances */
.rr-db {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: 150px 90px 1fr 150px 200px;
  grid-template-rows: 30px 1fr;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--card);
  overflow: hidden;
}
.rr-db-name {
  grid-row: 1 / span 2;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  padding: 0 18px;
  border-right: 1px solid var(--border);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--subtle);
}
.rr-db-name b {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
  color: var(--fg);
}
.rr-th,
.rr-td {
  display: flex;
  align-items: center;
  padding: 0 16px;
}
.rr-th {
  font-size: 12px;
  color: var(--muted);
  background: var(--bg);
  border-bottom: 1px solid var(--border);
}
.rr-td {
  font-size: 15px;
  color: var(--fg);
}
.rr-td.stuck {
  color: var(--bad);
}
.rr-ghost {
  border-left: 1px dashed transparent;
  color: var(--brand);
  transition: border-color 0.5s ease;
}
.rr-ghost.shown {
  border-left-color: color-mix(in srgb, var(--brand) 60%, transparent);
}
.rr-ghost-v {
  opacity: 0;
  transition: opacity 0.5s ease;
}
.rr-ghost.shown .rr-ghost-v {
  opacity: 1;
}
.rr-wire {
  position: absolute;
  top: 372px;
  height: 18px;
  border-left: 1px solid var(--border-strong);
  transition: opacity 0.5s ease;
}
.rr-wire.b {
  opacity: 0;
}
.rr-wire.b.shown {
  opacity: 1;
}
.rr-tick {
  position: absolute;
  left: 6px;
  top: 0;
  line-height: 25px;
  font-size: 11px;
  color: var(--brand);
}
.rr-tick.warn {
  color: var(--warn);
}

/* vitesse-dark, the theme of the deck's Shiki code blocks */
.t-sto {
  color: #cb7676;
}
.t-kw {
  color: #4d9375;
}
.t-str {
  color: #c98a7d;
}
.t-num {
  color: #4c9a91;
}
.t-fn {
  color: #80a665;
}
.t-var {
  color: #bd976a;
}
.t-prop {
  color: #b8a965;
}
.t-type {
  color: #5da994;
}
.t-punct {
  color: #858585;
}
</style>
