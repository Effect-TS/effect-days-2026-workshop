<script setup lang="ts">
// Code on the left, the spans it produces on the right. Click 1 lights PollTimer.run's
// Effect.fn name and draws a line to the root span. Click 2 does the same for WorkshopRoom
// and ResultsSink (one Effect.fn, two spans: the retry runs it again) and tags every
// fnUntraced helper "no span". Click 3 turns to Effect.withSpan: Auth.authenticate wraps
// an identity check in a span named after its gate, with the gate as an attribute; that
// span sits in a request's trace, under the HTTP server span. Click 4 shows the call site:
// the failed deliver span's exception stack names the line in PollTimer.ts that called it.
// The code is trimmed from the Exercise 1 solution (PollTimer.ts, ResultsSink.ts) and main
// (WorkshopRoom.ts, Auth.ts); the gutter shows the real line numbers, and the code is
// coloured like the deck's Shiki blocks (vitesse-dark). Every position is fixed, so the
// lines and the trace trees can be drawn without measuring the DOM.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 1136
const H = 492
const CODE_W = 640
const TREE_X = 714
const LINE = 19
const GAP = 10
const PAD = 14
const ROW = 32

type Seg = {
  readonly t: string
  readonly k?: "name" | "untraced" | "call" | "attrs"
}
type Line =
  | { readonly kind: "file"; readonly file: string }
  | { readonly kind: "gap" }
  | {
    readonly kind: "code"
    readonly no: number
    readonly segs: ReadonlyArray<Seg>
    readonly span?: ReadonlyArray<number>
    readonly at?: number
    readonly attrs?: boolean
    readonly untraced?: boolean
    readonly callSite?: boolean
  }

const fn = (
  no: number,
  before: string,
  name: string,
  after: string,
  span: ReadonlyArray<number>,
  at: number
): Line => ({
  kind: "code",
  no,
  segs: [{ t: before }, { t: `"${name}"`, k: "name" }, { t: after }],
  span,
  at
})
const untraced = (no: number, before: string, after: string): Line => ({
  kind: "code",
  no,
  segs: [{ t: before }, { t: "Effect.fnUntraced", k: "untraced" }, {
    t: after
  }],
  untraced: true
})
const plain = (no: number, t: string): Line => ({
  kind: "code",
  no,
  segs: [{ t }]
})

// A small TypeScript tokenizer, enough for the lines below: each token gets the colour
// Shiki's vitesse-dark theme gives it in the deck's code blocks.
type Tok = { readonly t: string; readonly c?: string }
const STORAGE = new Set(["const", "function"])
const KEYWORD = new Set(["yield", "export"])
const TOKEN = /(\s+)|(`[^`]*`|"[^"]*")|([A-Za-z_$][\w$]*)|(…)|(=>)|([^\s\w$])/g
// `after` is the rest of the line, so a name at the end of a segment still sees its `(`.
function tokens(
  text: string,
  whole: boolean,
  after: string
): ReadonlyArray<Tok> {
  if (whole) return [{ t: text, c: "str" }]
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

const lines: ReadonlyArray<Line> = [
  { kind: "file", file: "PollTimer.ts" },
  fn(30, "const run = Effect.fn(", "PollTimer.run", ")(function*(input) {", [
    0
  ], 1),
  plain(36, "  yield* room.activatePoll(input.pollId)"),
  plain(37, "  yield* Effect.sleep(input.duration)"),
  plain(38, "  yield* room.closePoll(input.pollId)"),
  plain(40, "  const snapshot = yield* room.getResults(input.pollId)"),
  {
    kind: "code",
    no: 41,
    segs: [
      { t: "  yield* " },
      { t: "sink.deliver(snapshot)", k: "call" },
      { t: ".pipe(Effect.retry(…))" }
    ],
    callSite: true
  },
  plain(45, "})"),
  { kind: "gap" },
  { kind: "file", file: "WorkshopRoom.ts" },
  untraced(217, "const loadPoll = ", "(function*(pollId) {…})"),
  untraced(251, "const recordTransition = ", "(…)"),
  fn(
    501,
    "const activatePoll = Effect.fn(",
    "WorkshopRoom.activatePoll",
    ")(…)",
    [1],
    2
  ),
  fn(
    535,
    "const closePoll = Effect.fn(",
    "WorkshopRoom.closePoll",
    ")(…)",
    [2],
    2
  ),
  fn(637, "const getResults = Effect.fn(", "WorkshopRoom.getResults", ")(…)", [
    3
  ], 2),
  { kind: "gap" },
  { kind: "file", file: "ResultsSink.ts" },
  fn(
    33,
    "deliver: Effect.fn(",
    "ResultsSink.deliver",
    ")(function*(snapshot) {…})",
    [4, 5],
    2
  ),
  { kind: "gap" },
  { kind: "file", file: "Auth.ts" },
  plain(35, "export const authenticate = (gate: AuthGate, check) =>"),
  plain(39, "  check.pipe(…,"),
  {
    kind: "code",
    no: 58,
    segs: [
      { t: "    Effect.withSpan(" },
      { t: "`Auth.${gate}`", k: "name" },
      { t: ", {" }
    ],
    span: [7],
    at: 3
  },
  {
    kind: "code",
    no: 59,
    segs: [
      { t: "      " },
      { t: "attributes: { [Telemetry.Attr.authGate]: gate }", k: "attrs" }
    ],
    attrs: true,
    at: 3
  },
  plain(60, "    }), …)")
]

// Each line's top edge, in order: file and code lines are LINE tall, gaps GAP.
const tops = lines.reduce<Array<number>>(
  (acc, line, i) => [
    ...acc,
    i === 0 ? PAD : acc[i - 1]! + (lines[i - 1]!.kind === "gap" ? GAP : LINE)
  ],
  []
)
const midY = (i: number) => tops[i]! + LINE / 2

const colors = {
  PollTimer: "var(--brand)",
  WorkshopRoom: "#60a5fa",
  ResultsSink: "#f472b6",
  Auth: "#c084fc",
  http: "#a1a1aa",
  error: "#f87171"
} as const

// The right column, top to bottom: the Timed Poll run's trace, the exception stack of
// its failed deliver, then a request's trace whose auth gate made a span.
const HEAD = 30
const ROOM = 16
const POLL_TOP = HEAD + 6
const STACK_TOP = POLL_TOP + ROW * 6 + ROOM
// The card's border, padding, header, error line and three frames.
const STACK_H = 1 + 10 + 26 + 4 + 18 * 3 + 10 + 1
const HTTP_HEAD = STACK_TOP + STACK_H + ROOM
const HTTP_TOP = HTTP_HEAD + HEAD + 6

type Span = {
  readonly name: string
  readonly note?: string
  readonly color: string
  readonly depth: number
  readonly at: number
  readonly top: number
  readonly tag?: string
}
const poll = (i: number) => POLL_TOP + ROW * i
const spans: ReadonlyArray<Span> = [
  {
    name: "PollTimer.run",
    color: colors.PollTimer,
    depth: 0,
    at: 1,
    top: poll(0)
  },
  {
    name: "WorkshopRoom.activatePoll",
    color: colors.WorkshopRoom,
    depth: 1,
    at: 2,
    top: poll(1)
  },
  {
    name: "WorkshopRoom.closePoll",
    color: colors.WorkshopRoom,
    depth: 1,
    at: 2,
    top: poll(2)
  },
  {
    name: "WorkshopRoom.getResults",
    color: colors.WorkshopRoom,
    depth: 1,
    at: 2,
    top: poll(3)
  },
  {
    name: "ResultsSink.deliver",
    color: colors.error,
    depth: 1,
    at: 2,
    top: poll(4),
    tag: "✕"
  },
  {
    name: "ResultsSink.deliver",
    color: colors.ResultsSink,
    depth: 1,
    at: 2,
    top: poll(5),
    tag: "retry 1"
  },
  {
    name: "GET /api/facilitator/presentations",
    color: colors.http,
    depth: 0,
    at: 3,
    top: HTTP_TOP
  },
  {
    name: "Auth.facilitator",
    color: colors.Auth,
    depth: 1,
    at: 3,
    top: HTTP_TOP + ROW
  }
]
const spanY = (i: number) => spans[i]!.top + ROW / 2
const ATTR_TOP = HTTP_TOP + ROW * 2
const ATTR_Y = ATTR_TOP + 11

// The trace trees, drawn in SVG under their dots: a trunk from the root dot's bottom
// edge down to the last child, a tee to each child, the last one a rounded elbow. Every
// line ends under a dot, and the dot is painted over it, so no stroke end shows. Centres
// sit on half pixels so the 1px lines stay crisp.
const DOT_R = 4.5
const ROOT_X = DOT_R
const CHILD_X = 26 + DOT_R
const dotY = (i: number) => spans[i]!.top + ROW / 2 + 0.5
const tree = spans.flatMap((span, i) => {
  if (span.depth === 0) return []
  const root = spans.slice(0, i).findLastIndex((s) => s.depth === 0)
  const prev = i - 1
  const last = spans[i + 1]?.depth !== 1
  const from = prev === root ? dotY(root) + DOT_R : dotY(prev)
  const y = dotY(i)
  const r = 6
  return [{
    key: i,
    at: span.at,
    d: last
      ? `M ${ROOT_X} ${from} V ${y - r} Q ${ROOT_X} ${y}, ${
        ROOT_X + r
      } ${y} H ${CHILD_X}`
      : `M ${ROOT_X} ${from} V ${y} M ${ROOT_X} ${y} H ${CHILD_X}`
  }]
})
const dots = spans.map((span, i) => ({
  key: i,
  at: span.at,
  color: span.color,
  cx: span.depth === 0 ? ROOT_X : CHILD_X,
  cy: dotY(i)
}))

// One curve per Effect.fn or withSpan name and span it produced.
const links = lines.flatMap((line, i) =>
  line.kind === "code" && line.span
    ? line.span.map((s) => ({
      key: `${i}-${s}`,
      at: line.at!,
      color: spans[s]!.color,
      dashed: false,
      d: curve(CODE_W, midY(i), TREE_X - 6, spanY(s))
    }))
    : line.kind === "code" && line.attrs
    ? [{
      key: `${i}-attrs`,
      at: line.at!,
      color: colors.Auth,
      dashed: true,
      d: curve(CODE_W, midY(i), TREE_X + 46, ATTR_Y)
    }]
    : []
)
function curve(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
}

const callLine = lines.findIndex((l) => l.kind === "code" && l.callSite)
// The card's border, padding, header and error line sit above the hot frame.
const STACK_LINE_Y = STACK_TOP + 1 + 10 + 26 + 4 + 18 + 9
const callLink = curve(TREE_X, STACK_LINE_Y, CODE_W, midY(callLine))

const shown = (at: number) => props.step >= at
const callSite = computed(() => props.step >= 4)
</script>

<template>
  <div
    class="bs"
    :class="{
      still: !live,
      s1: step >= 1,
      s2: step >= 2,
      s3: step >= 3,
      s4: callSite
    }"
    :style="{ width: `${W}px`, height: `${H}px`, '--row': `${ROW}px` }"
  >
    <div class="bs-code mono" :style="{ width: `${CODE_W}px` }">
      <template v-for="(line, i) in lines" :key="i">
        <div
          v-if="line.kind === 'file'"
          class="bs-file"
          :style="{ top: `${tops[i]}px` }"
        >
          {{ line.file }}
        </div>
        <div
          v-else-if="line.kind === 'code'"
          class="bs-line"
          :class="{
            lit: line.at !== undefined && shown(line.at),
            untraced: line.untraced,
            call: line.callSite
          }"
          :style="{ top: `${tops[i]}px` }"
        >
          <span class="bs-no">{{ line.no }}</span>
          <span class="bs-src"><span
              v-for="(seg, j) in line.segs"
              :key="j"
              :class="seg.k && `bs-${seg.k}`"
            ><span
                v-for='(tok, n) in tokens(
                  seg.t,
                  seg.k === "name",
                  line.segs.slice(j + 1).map((s) => s.t).join("")
                )'
                :key="n"
                :class="tok.c && `t-${tok.c}`"
              >{{ tok.t }}</span></span></span>
          <span v-if="line.untraced" class="bs-nospan">no span</span>
        </div>
      </template>
    </div>

    <svg
      class="bs-links"
      :width="W"
      :height="H"
      :viewBox="`0 0 ${W} ${H}`"
      aria-hidden="true"
    >
      <path
        v-for="link in links"
        :key="link.key"
        class="bs-link"
        :class="{ shown: shown(link.at), dashed: link.dashed }"
        :d="link.d"
        :stroke="link.color"
        pathLength="1"
      />
      <path class="bs-call-link" :class="{ shown: callSite }" :d="callLink" />
    </svg>

    <svg
      class="bs-trees"
      :style="{ left: `${TREE_X}px` }"
      :width="W - TREE_X"
      :height="H"
      aria-hidden="true"
    >
      <path
        v-for="edge in tree"
        :key="edge.key"
        class="bs-edge"
        :class="{ shown: shown(edge.at) }"
        :d="edge.d"
      />
      <circle
        v-for="dot in dots"
        :key="dot.key"
        class="bs-node"
        :class="{ shown: shown(dot.at) }"
        :cx="dot.cx"
        :cy="dot.cy"
        :r="DOT_R"
        :fill="dot.color"
      />
    </svg>

    <div class="bs-tree" :style="{ left: `${TREE_X}px` }">
      <div class="bs-tree-head mono" :style="{ top: '0px' }">
        Trace · a Timed Poll run
      </div>
      <div
        class="bs-tree-head mono bs-http-head"
        :style="{ top: `${HTTP_HEAD}px` }"
      >
        Trace · a Facilitator request
      </div>
      <div
        v-for="(span, i) in spans"
        :key="i"
        class="bs-span mono"
        :class="{ shown: shown(span.at), child: span.depth > 0 }"
        :style="{ top: `${span.top}px` }"
      >
        <span class="bs-dot-slot"></span>
        {{ span.name }}
        <span v-if="span.note" class="bs-note">{{ span.note }}</span>
        <span
          v-if="span.tag"
          class="bs-tag"
          :style="{ color: span.color }"
        >{{ span.tag }}</span>
      </div>
      <div
        class="bs-attr mono"
        :class="{ shown: shown(3) }"
        :style="{ top: `${ATTR_TOP}px` }"
      >
        <span class="bs-attr-key">workshop.auth.gate:</span>
        <span class="bs-attr-val">"facilitator"</span>
      </div>

      <div
        class="bs-stack mono"
        :style="{ top: `${STACK_TOP}px`, height: `${STACK_H}px` }"
      >
        <div class="bs-stack-head">
          <span class="bs-dot" :style="{ background: colors.error }"></span>
          exception.stacktrace · ResultsSink.deliver
        </div>
        <div class="bs-stack-err">ResultsDeliveryFailed: …</div>
        <div class="bs-stack-at hot">
          at ResultsSink.deliver (<b>PollTimer.ts:41</b>)
        </div>
        <div class="bs-stack-at">
          at ResultsSink.deliver (definition) (ResultsSink.ts:33)
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bs {
  position: relative;
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
}
.bs.still * {
  transition: none !important;
}
.bs-code {
  position: absolute;
  inset: 0 auto 0 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.bs-file,
.bs-line {
  position: absolute;
  left: 0;
  right: 0;
  height: 20px;
  display: flex;
  align-items: center;
  white-space: pre;
  font-size: 13px;
  letter-spacing: 0;
}
.bs-file {
  padding-left: 14px;
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--subtle);
}
.bs-no {
  flex-shrink: 0;
  width: 44px;
  padding-right: 12px;
  text-align: right;
  font-size: 11px;
  color: color-mix(in srgb, var(--subtle) 70%, transparent);
}
.bs-src {
  color: var(--fg-2);
  transition: opacity 0.4s ease;
}
.bs-name,
.bs-attrs,
.bs-call {
  border-radius: 4px;
  transition: color 0.4s ease, background 0.4s ease, box-shadow 0.4s ease;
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
.bs-line.lit .bs-name *,
.bs-line.lit .bs-attrs *,
.s4 .bs-call * {
  color: inherit;
}
.bs-line.lit .bs-attrs {
  color: #0b0b0c;
  background: color-mix(in srgb, #c084fc 70%, transparent);
  box-shadow: 0 0 0 2px color-mix(in srgb, #c084fc 70%, transparent);
}
.bs-line.lit .bs-name {
  color: #0b0b0c;
  background: var(--brand);
  box-shadow: 0 0 0 2px var(--brand);
  font-weight: 700;
}
.s2 .bs-line.untraced .bs-src {
  opacity: 0.4;
}
.bs-nospan {
  margin-left: auto;
  margin-right: 12px;
  padding: 0 8px;
  font-size: 11px;
  line-height: 16px;
  border: 1px dashed var(--border-strong);
  border-radius: 999px;
  color: var(--subtle);
  opacity: 0;
  transition: opacity 0.4s ease;
}
.s2 .bs-nospan {
  opacity: 1;
}
.s4 .bs-call {
  color: #0b0b0c;
  background: #fbbf24;
  box-shadow: 0 0 0 2px #fbbf24;
  font-weight: 700;
}

.bs-links {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}
.bs-link {
  fill: none;
  stroke-width: 2;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.7s var(--ease);
}
.bs-link.shown {
  stroke-dashoffset: 0;
}
.bs-link.dashed {
  stroke-width: 1.5;
  opacity: 0.8;
}
.bs-call-link {
  fill: none;
  stroke: #fbbf24;
  stroke-width: 2;
  stroke-dasharray: 5 5;
  opacity: 0;
  transition: opacity 0.5s ease 0.3s;
}
.bs-call-link.shown {
  opacity: 1;
}

.bs-tree {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
}
.bs-tree-head {
  position: absolute;
  left: 0;
  right: 0;
  height: 30px;
  padding-top: 6px;
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--subtle);
  border-bottom: 1px solid var(--border);
}
.bs-span {
  position: absolute;
  left: 0;
  right: 0;
  height: var(--row);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  color: var(--fg-2);
  opacity: 0.18;
  transition: opacity 0.4s ease 0.4s;
}
.bs-span.shown {
  opacity: 1;
}
.bs-span.child {
  padding-left: 26px;
}
.bs-trees {
  position: absolute;
  top: 0;
  overflow: visible;
  pointer-events: none;
}
.bs-edge {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 1;
}
.bs-edge,
.bs-node {
  opacity: 0.18;
  transition: opacity 0.4s ease 0.4s;
}
.bs-edge.shown,
.bs-node.shown {
  opacity: 1;
}
.bs-dot-slot {
  flex-shrink: 0;
  width: 9px;
}
.bs-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.bs-http-head {
  opacity: 0.18;
  transition: opacity 0.4s ease 0.4s;
}
.s3 .bs-http-head {
  opacity: 1;
}
.bs-note {
  font-size: 12px;
  color: var(--subtle);
}
.bs-attr {
  position: absolute;
  left: 52px;
  height: 22px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  font-size: 12px;
  border: 1px solid color-mix(in srgb, #c084fc 45%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, #c084fc 8%, transparent);
  opacity: 0;
  transition: opacity 0.4s ease 0.5s;
}
.bs-attr.shown {
  opacity: 1;
}
.bs-attr-key {
  color: var(--muted);
}
.bs-attr-val {
  color: #d8b4fe;
}
.bs-tag {
  font-size: 13px;
  font-weight: 700;
}
.bs-stack {
  position: absolute;
  left: 0;
  right: 0;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, #f87171 35%, transparent);
  border-radius: 10px;
  background: var(--bg);
  font-size: 11.5px;
  line-height: 18px;
  opacity: 0.18;
  transition: opacity 0.4s ease;
}
.s4 .bs-stack {
  opacity: 1;
}
.bs-stack-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 26px;
  margin-bottom: 4px;
  font-size: 13px;
  color: var(--fg);
  border-bottom: 1px solid var(--border);
}
.bs-stack-err {
  color: #f87171;
}
.bs-stack-at {
  padding-left: 8px;
  font-size: 11.5px;
  white-space: nowrap;
  color: var(--muted);
}
.bs-stack-at.hot b {
  color: #fbbf24;
}
</style>
