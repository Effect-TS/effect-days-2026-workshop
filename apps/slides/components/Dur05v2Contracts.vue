<script setup lang="ts">
// Lecture 4, slide 5, option 2: contract next to contract. PollTimerShape from Lecture 2
// on the left, the TimedPoll Workflow.make call on the right, rows aligned so the
// matching parts sit side by side. Click 1 links the run's input to the payload, click 2
// the success type and each error to their schemas, click 3 marks the idempotency key,
// which has no partner. Click 4 lifts both panels and shows what the key does: two
// execute calls with the same pollId hash to one execution id and share one run, a
// different pollId starts a second run. Positions are fixed, so the links are drawn
// without measuring the DOM.
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 1136
const H = 494
const PANEL_W = 520
const RIGHT_X = W - PANEL_W
const HEAD = 44
const PAD = 10
const LINE = 23
const ROWS = 12
const PANEL_H = HEAD + PAD * 2 + LINE * ROWS
const BAND_TOP = PANEL_H + 18
// Until the last click the panels sit in the middle of the slide.
const LIFT = (H - PANEL_H) / 2

type Group = "in" | "ok" | "err" | "key"
const colors: Record<Group, string> = {
  in: "var(--brand)",
  ok: "#60a5fa",
  err: "#f87171",
  key: "#fbbf24"
}
const at: Record<Group, number> = { in: 1, ok: 2, err: 2, key: 3 }

type Seg = { readonly t: string; readonly g?: Group }
type Row = ReadonlyArray<Seg>
const s = (t: string, g?: Group): Seg => ({ t, g })

const left: ReadonlyArray<Row> = [
  [s("interface PollTimerShape {")],
  [s("  readonly run: ("), s("input", "in"), s(": {")],
  [s("    readonly "), s("pollId: PollId", "in")],
  [s("    readonly "), s("duration: Duration.Input", "in")],
  [s("  }) => Effect.Effect<")],
  [s("    "), s("ResultsSnapshot", "ok"), s(",")],
  [s("    "), s("PollNotFound", "err")],
  [s("    | "), s("ResultsDeliveryFailed", "err")],
  [s("  >")],
  [s("}")],
  [],
  []
]

const right: ReadonlyArray<Row> = [
  [s("const TimedPoll = Workflow.make(\"TimedPoll\", {")],
  [s("  "), s("payload", "in"), s(": {")],
  [s("    "), s("pollId: PollId", "in"), s(",")],
  [s("    "), s("duration: Schema.Duration", "in")],
  [s("  },")],
  [s("  success: "), s("ResultsSnapshot", "ok"), s(",")],
  [s("  error: Schema.Union([")],
  [s("    "), s("PollNotFound", "err"), s(",")],
  [s("    "), s("ResultsDeliveryFailed", "err")],
  [s("  ]),")],
  [s("  idempotencyKey: ({ pollId }) => String(pollId)", "key")],
  [s("})")]
]

// Left row → right row, one curve each.
const pairs: ReadonlyArray<readonly [number, number, Group]> = [
  [1, 1, "in"],
  [2, 2, "in"],
  [3, 3, "in"],
  [5, 5, "ok"],
  [6, 7, "err"],
  [7, 8, "err"]
]
const KEY_ROW = 10
const rowY = (i: number) => HEAD + PAD + LINE * i + LINE / 2
const links = pairs.map(([l, r, g]) => {
  const x1 = PANEL_W
  const x2 = RIGHT_X
  const y1 = rowY(l)
  const y2 = rowY(r)
  const mx = (x1 + x2) / 2
  return {
    key: `${l}-${r}`,
    g,
    d: `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
  }
})

// A small TypeScript tokenizer coloured like the deck's Shiki theme (vitesse-dark).
type Tok = { readonly t: string; readonly c?: string }
const STORAGE = new Set(["const", "interface", "readonly"])
const TOKEN = /(\s+)|("[^"]*")|([A-Za-z_$][\w$]*)|(=>)|([^\s\w$])/g
function tokens(text: string, after: string): ReadonlyArray<Tok> {
  const out: Array<Tok> = []
  for (const m of text.matchAll(TOKEN)) {
    const [t, space, str, id] = m
    const i = m.index!
    const next = (text.slice(i + t.length) + after).trimStart()[0]
    const prev = text.slice(0, i).trimEnd().slice(-1)
    out.push(
      space ?
        { t }
        : str ?
        { t, c: "str" }
        : id ?
        {
          t,
          c: STORAGE.has(t) ?
            "sto"
            : next === "(" ?
            "fn"
            : next === ":" ?
            "prop"
            : prev === "." ?
            "prop"
            : /^[A-Z]/.test(t) ?
            "type"
            : "var"
        }
        : { t, c: t === "=>" ? "sto" : "punct" }
    )
  }
  return out
}
const rest = (row: Row, j: number) =>
  row.slice(j + 1).map((seg) => seg.t).join("")

const shown = (g: Group) => props.step >= at[g]

// The last click: three execute calls, the ids they hash to, the runs they reach.
const CALL_W = 340
const CHIP_H = 34
const ID_X = 452
const ID_W = 300
const RUN_X = 856
const calls = [
  { y: 0, pollId: 42 },
  { y: 50, pollId: 42 },
  { y: 104, pollId: 43 }
]
const ids = [
  { y: 25, pollId: 42 },
  { y: 104, pollId: 43 }
]
const runs = [
  { y: 25, label: "one run", sub: "both callers await it" },
  { y: 104, label: "a second run", sub: "another id" }
]
const mid = (y: number) => y + CHIP_H / 2
const flow = (x1: number, y1: number, x2: number, y2: number) => {
  const mx = (x1 + x2) / 2
  return `M ${x1} ${mid(y1)} C ${mx} ${mid(y1)}, ${mx} ${mid(y2)}, ${x2} ${
    mid(y2)
  }`
}
const flows = [
  flow(CALL_W, calls[0]!.y, ID_X, ids[0]!.y),
  flow(CALL_W, calls[1]!.y, ID_X, ids[0]!.y),
  flow(CALL_W, calls[2]!.y, ID_X, ids[1]!.y),
  flow(ID_X + ID_W, ids[0]!.y, RUN_X, runs[0]!.y),
  flow(ID_X + ID_W, ids[1]!.y, RUN_X, runs[1]!.y)
]
</script>

<template>
  <div
    class="dc"
    :class="{ still: !live, merged: step >= 4 }"
    :style="{
      width: `${W}px`,
      height: `${H}px`,
      '--line': `${LINE}px`,
      '--head': `${HEAD}px`
    }"
  >
    <div
      class="dc-top"
      :style="{
        height: `${PANEL_H}px`,
        transform: step >= 4 ? 'none' : `translateY(${LIFT}px)`
      }"
    >
      <div
        v-for='(side, n) in [
          {
            rows: left,
            x: 0,
            file: "Lecture 2 · PollTimer.ts",
            sub: "types · the compiler checks"
          },
          {
            rows: right,
            x: RIGHT_X,
            file: "Now · TimedPoll.ts",
            sub: "schemas · the engine stores"
          }
        ]'
        :key="n"
        class="dc-panel mono"
        :style="{ left: `${side.x}px`, width: `${PANEL_W}px` }"
      >
        <div class="dc-head">
          <span class="dc-file">{{ side.file }}</span>
          <span class="dc-sub">{{ side.sub }}</span>
        </div>
        <div
          v-for="(row, i) in side.rows"
          :key="i"
          class="dc-line"
          :style="{ top: `${HEAD + PAD + LINE * i}px` }"
        >
          <span
            v-for="(seg, j) in row"
            :key="j"
            class="dc-seg"
            :class="seg.g && { mark: true, lit: shown(seg.g) }"
            :style="seg.g && { '--c': colors[seg.g] }"
          ><span
              v-for="(tok, k) in tokens(seg.t, rest(row, j))"
              :key="k"
              :class="tok.c && `t-${tok.c}`"
            >{{ tok.t }}</span></span>
        </div>
        <div
          v-if="n === 0"
          class="dc-ghost"
          :class="{ shown: shown('key') }"
          :style="{ top: `${HEAD + PAD + LINE * KEY_ROW}px` }"
        >
          no partner in PollTimerShape
        </div>
      </div>

      <svg
        class="dc-links"
        :width="W"
        :height="PANEL_H"
        :viewBox="`0 0 ${W} ${PANEL_H}`"
        aria-hidden="true"
      >
        <path
          v-for="link in links"
          :key="link.key"
          class="dc-link"
          :class="{ shown: shown(link.g) }"
          :d="link.d"
          :stroke="colors[link.g]"
          pathLength="1"
        />
      </svg>
      <div
        class="dc-new mono"
        :class="{ shown: shown('key') }"
        :style="{
          left: `${PANEL_W}px`,
          width: `${RIGHT_X - PANEL_W}px`,
          top: `${rowY(KEY_ROW) - 11}px`
        }"
      >
        <span>new</span>
      </div>
    </div>

    <div
      class="dc-band mono"
      :class="{ shown: step >= 4 }"
      :style="{ top: `${BAND_TOP}px`, height: `${H - BAND_TOP}px` }"
    >
      <svg
        class="dc-flows"
        :width="W"
        :height="H - BAND_TOP"
        aria-hidden="true"
      >
        <path
          v-for="(d, i) in flows"
          :key="i"
          class="dc-flow"
          :d="d"
          pathLength="1"
        />
      </svg>
      <div
        v-for="(call, i) in calls"
        :key="`c${i}`"
        class="dc-chip dc-call"
        :style="{ top: `${call.y}px`, width: `${CALL_W}px` }"
      >
        <span class="dc-src"><span class="t-var">TimedPoll</span><span
            class="t-punct"
          >.</span><span class="t-fn">execute</span><span class="t-punct">({
          </span><span class="t-prop">pollId</span><span class="t-punct">:
          </span><span class="dc-num" :class="{ same: call.pollId === 42 }">{{
            call.pollId
          }}</span><span class="t-punct">, … })</span></span>
      </div>
      <div
        v-for="(id, i) in ids"
        :key="`i${i}`"
        class="dc-chip dc-id"
        :style="{ top: `${id.y}px`, left: `${ID_X}px`, width: `${ID_W}px` }"
      >
        <span class="dc-label">id</span>
        <span>hash("TimedPoll", "{{ id.pollId }}")</span>
      </div>
      <div
        v-for="(run, i) in runs"
        :key="`r${i}`"
        class="dc-chip dc-run"
        :style="{ top: `${run.y}px`, left: `${RUN_X}px`, right: '0px' }"
      >
        <span class="dc-run-label">{{ run.label }}</span>
        <span class="dc-run-sub">{{ run.sub }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dc {
  position: relative;
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
}
.dc.still * {
  transition: none !important;
}
.dc-top {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  transition: transform 0.7s var(--ease);
}
.dc-panel {
  position: absolute;
  top: 0;
  bottom: 0;
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.dc-head {
  height: var(--head);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
  letter-spacing: 0.06em;
}
.dc-file {
  color: var(--fg-2);
}
.dc-sub {
  color: var(--subtle);
  font-size: 12px;
}
.dc-line {
  position: absolute;
  left: 18px;
  right: 12px;
  height: var(--line);
  display: flex;
  align-items: center;
  white-space: pre;
  font-size: 15px;
  letter-spacing: 0;
  color: var(--fg-2);
}
.dc-seg.mark {
  border-radius: 4px;
  transition: background 0.4s ease, box-shadow 0.4s ease;
}
.dc-seg.mark.lit {
  background: color-mix(in srgb, var(--c) 18%, transparent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 18%, transparent);
}
.dc-seg.mark.lit * {
  color: var(--c);
  transition: color 0.4s ease;
}
/* vitesse-dark, the theme of the deck's Shiki code blocks */
.t-sto {
  color: #cb7676;
}
.t-str {
  color: #c98a7d;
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

.dc-ghost {
  position: absolute;
  left: 18px;
  height: var(--line);
  display: flex;
  align-items: center;
  padding: 0 12px;
  font-size: 13px;
  color: #fbbf24;
  border: 1px dashed color-mix(in srgb, #fbbf24 60%, transparent);
  border-radius: 6px;
  opacity: 0;
  transition: opacity 0.4s ease 0.2s;
}
.dc-ghost.shown {
  opacity: 1;
}
.dc-links {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}
.dc-link {
  fill: none;
  stroke-width: 2;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.7s var(--ease);
}
.dc-link.shown {
  stroke-dashoffset: 0;
}
.dc-new {
  position: absolute;
  height: 22px;
  display: flex;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.4s ease 0.2s;
}
.dc-new span {
  padding: 0 10px;
  font-size: 12px;
  line-height: 20px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #fbbf24;
  border: 1px solid color-mix(in srgb, #fbbf24 60%, transparent);
  border-radius: 999px;
}
.dc-new.shown {
  opacity: 1;
}

.dc-band {
  position: absolute;
  left: 0;
  right: 0;
  opacity: 0;
  transition: opacity 0.5s ease 0.4s;
}
.dc-band.shown {
  opacity: 1;
}
.dc-flows {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.dc-flow {
  fill: none;
  stroke: color-mix(in srgb, #fbbf24 70%, transparent);
  stroke-width: 2;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.7s var(--ease) 0.6s;
}
.dc-band.shown .dc-flow {
  stroke-dashoffset: 0;
}
.dc-chip {
  position: absolute;
  height: 34px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  font-size: 14px;
  border-radius: 8px;
  background: var(--bg);
  white-space: nowrap;
}
.dc-call {
  left: 0;
  border: 1px solid var(--border-strong);
  gap: 0;
}
.dc-src {
  white-space: pre;
}
.dc-num {
  color: #4c9a91;
}
.dc-num.same {
  color: #fbbf24;
  font-weight: 700;
}
.dc-id {
  border: 1px solid color-mix(in srgb, #fbbf24 60%, transparent);
  color: var(--fg-2);
}
.dc-label {
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #fbbf24;
}
.dc-run {
  border: 1px solid var(--border-strong);
  justify-content: space-between;
}
.dc-run-label {
  color: var(--fg);
}
.dc-run-sub {
  font-size: 12px;
  color: var(--subtle);
}
</style>
