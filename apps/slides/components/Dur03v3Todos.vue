<script setup lang="ts">
// The v1 Timed Poll body from Exercise 2 (PollTimer.ts `steps`, trimmed) with two TODOs
// in it. Click 1 lights "survive eviction" and expands it into the four things a
// hand-rolled fix needs: a runs table, an alarm, resume logic and cleanup. Click 2 lights
// "don't deliver twice" and expands it into a stored key that every attempt reuses.
// Positions are fixed so the connectors can be drawn without measuring the DOM. Code is
// coloured like the deck's Shiki blocks (vitesse-dark).
import { useSlideContext } from "@slidev/client"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const W = 1136
const H = 460
const CODE_W = 548
const CODE_TOP = 22
const HEAD = 38
const LINE = 27
const RIGHT_X = 624
const RIGHT_W = W - RIGHT_X

type Line = { readonly t: string; readonly todo?: 1 | 2 }
const lines: ReadonlyArray<Line> = [
  { t: "const steps = Effect.fn(function*(input) {" },
  { t: "  yield* room.activatePoll(input.pollId)" },
  { t: "  // TODO: survive eviction", todo: 1 },
  { t: "  yield* Effect.sleep(input.duration)" },
  { t: "  yield* room.closePoll(input.pollId)" },
  { t: "" },
  { t: "  const snapshot = yield* room.getResults(input.pollId)" },
  { t: "  // TODO: don't deliver twice", todo: 2 },
  { t: "  yield* sink.deliver(snapshot).pipe(" },
  { t: "    Effect.retry({ schedule, times: 3 })" },
  { t: "  )" },
  { t: "  return snapshot" },
  { t: "})" }
]
const CODE_H = HEAD + 8 + lines.length * LINE + 12
const lineTop = (i: number) => CODE_TOP + HEAD + 8 + i * LINE
const lineMid = (i: number) => lineTop(i) + LINE / 2

// A small TypeScript tokenizer, enough for the lines above.
type Tok = { readonly t: string; readonly c?: string }
const STORAGE = new Set(["const", "function"])
const KEYWORD = new Set(["yield", "return"])
const TOKEN = /(\s+)|("[^"]*")|([A-Za-z_$][\w$]*)|(\d+)|(=>)|([^\s\w$])/g
function tokens(text: string): ReadonlyArray<Tok> {
  if (text.trimStart().startsWith("//")) {
    const indent = text.length - text.trimStart().length
    return [{ t: text.slice(0, indent) }, { t: text.slice(indent), c: "todo" }]
  }
  const out: Array<Tok> = []
  for (const m of text.matchAll(TOKEN)) {
    const [t, space, str, id, num] = m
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
            : /^[A-Z]/.test(t) ?
            "type"
            : "var"
        }
        : t === "*" && out.at(-1)?.c && ["sto", "kw"].includes(out.at(-1)!.c!)
        ? { t, c: out.at(-1)!.c! }
        : { t, c: "punct" }
    )
  }
  return out
}

type Item = { readonly title: string; readonly code: string }
type Group = {
  readonly todo: 1 | 2
  readonly label: string
  readonly top: number
  readonly items: ReadonlyArray<Item>
}
const CARD = 54
const CARD_GAP = 6
const GROUP_HEAD = 36
const GROUP_PAD = 10
const groupHeight = (g: Group) =>
  GROUP_HEAD + g.items.length * CARD + (g.items.length - 1) * CARD_GAP +
  GROUP_PAD

const evictionItems: ReadonlyArray<Item> = [
  {
    title: "A runs table with a status per step",
    code: "poll_runs(poll_id, step, status, wake_at)"
  },
  {
    title: "An alarm to wake the object after the wait",
    code: "ctx.storage.setAlarm(wakeAt)"
  },
  {
    title: "Resume logic that skips finished steps",
    code: "alarm(): load the run, continue at run.step"
  },
  {
    title: "Cleanup for runs that finished",
    code: "DELETE FROM poll_runs WHERE status = 'done'"
  }
]
const deliveryItems: ReadonlyArray<Item> = [
  {
    title: "A key per delivery, saved before attempt 1",
    code: "INSERT INTO deliveries (run_id, key)"
  },
  {
    title: "The same key on every retry and resume",
    code: "headers: { \"Idempotency-Key\": key }"
  }
]
const g1: Group = {
  todo: 1,
  label: "survive eviction",
  top: 0,
  items: evictionItems
}
const g2: Group = {
  todo: 2,
  label: "don't deliver twice",
  top: groupHeight(g1) + 18,
  items: deliveryItems
}
const groups = [g1, g2]

const todoLine = (todo: 1 | 2) => lines.findIndex((l) => l.todo === todo)
// From the end of the TODO comment, out of the code panel, to the group's left edge.
const link = (g: Group) => {
  const i = todoLine(g.todo)
  const x0 = 54 + lines[i]!.t.length * 8.4 + 8
  const y0 = lineMid(i)
  const x1 = RIGHT_X - 2
  const y1 = g.top + groupHeight(g) / 2
  const xm = CODE_W + (RIGHT_X - CODE_W) / 2
  return `M ${x0} ${y0} H ${
    CODE_W + 10
  } C ${xm} ${y0}, ${xm} ${y1}, ${x1} ${y1}`
}

const shown = (todo: number) => props.step >= todo
</script>

<template>
  <div
    class="dt"
    :class="{ still: !live }"
    :style="{ width: `${W}px`, height: `${H}px` }"
  >
    <div
      class="dt-code mono"
      :style="{ top: `${CODE_TOP}px`, width: `${CODE_W}px`, height: `${CODE_H}px` }"
    >
      <div class="dt-file" :style="{ height: `${HEAD}px` }">
        PollTimer.ts<span>v1, Exercise 2</span>
      </div>
    </div>
    <div
      v-for="(line, i) in lines"
      :key="i"
      class="dt-line mono"
      :class="{ todo: line.todo, lit: line.todo && shown(line.todo) }"
      :style="{ top: `${lineTop(i)}px`, height: `${LINE}px` }"
    >
      <span class="dt-no">{{ i + 1 }}</span>
      <span class="dt-src"><span
          v-for="(tok, n) in tokens(line.t)"
          :key="n"
          :class="tok.c && `t-${tok.c}`"
        >{{ tok.t }}</span></span>
    </div>

    <svg class="dt-links" :viewBox="`0 0 ${W} ${H}`" :width="W" :height="H">
      <path
        v-for="g in groups"
        :key="g.todo"
        class="dt-link"
        :class="{ shown: shown(g.todo) }"
        pathLength="1"
        :d="link(g)"
      />
    </svg>

    <div
      v-for="g in groups"
      :key="g.todo"
      class="dt-group"
      :class="{ shown: shown(g.todo) }"
      :style="{
        left: `${RIGHT_X}px`,
        top: `${g.top}px`,
        width: `${RIGHT_W}px`,
        height: `${groupHeight(g)}px`
      }"
    >
      <div class="dt-group-head mono" :style="{ height: `${GROUP_HEAD}px` }">
        <span class="dt-todo">TODO</span>{{ g.label }}
        <span class="dt-count">{{ g.items.length }} pieces</span>
      </div>
      <div
        v-for="(item, k) in g.items"
        :key="k"
        class="dt-card"
        :style="{
          top: `${GROUP_HEAD + k * (CARD + CARD_GAP)}px`,
          height: `${CARD}px`,
          '--delay': `${0.25 + k * 0.12}s`
        }"
      >
        <div class="dt-title">{{ item.title }}</div>
        <div class="dt-snippet mono">{{ item.code }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dt {
  position: relative;
  --todo: #fbbf24;
  --ease: cubic-bezier(0.65, 0, 0.35, 1);
}
.dt.still * {
  transition: none !important;
}
.dt-code {
  position: absolute;
  left: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.dt-file {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
  border-bottom: 1px solid var(--border);
}
.dt-file > span {
  color: var(--subtle);
}
.dt-line {
  position: absolute;
  left: 0;
  width: 548px;
  display: flex;
  align-items: center;
  white-space: pre;
  font-size: 14px;
  letter-spacing: 0;
}
.dt-no {
  flex-shrink: 0;
  width: 44px;
  padding-right: 14px;
  text-align: right;
  font-size: 11px;
  color: color-mix(in srgb, var(--subtle) 70%, transparent);
}
.dt-src {
  padding-left: 10px;
  color: var(--fg-2);
}
.t-todo {
  color: #758575;
  border-radius: 4px;
  transition: color 0.4s ease, background 0.4s ease, box-shadow 0.4s ease;
}
.dt-line.lit .t-todo {
  color: #0b0b0c;
  background: var(--todo);
  box-shadow: 0 0 0 2px var(--todo);
  font-weight: 700;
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

.dt-links {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}
.dt-link {
  fill: none;
  stroke: var(--todo);
  stroke-width: 2;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.6s var(--ease);
}
.dt-link.shown {
  stroke-dashoffset: 0;
}

.dt-group {
  position: absolute;
  border: 1px solid color-mix(in srgb, var(--todo) 45%, transparent);
  border-radius: 14px;
  background: color-mix(in srgb, var(--todo) 4%, var(--bg));
  opacity: 0;
  transform: translateX(-10px);
  transition: opacity 0.4s ease 0.3s, transform 0.4s var(--ease) 0.3s;
}
.dt-group.shown {
  opacity: 1;
  transform: none;
}
.dt-group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
  font-size: 14px;
  color: var(--fg);
}
.dt-todo {
  padding: 0 6px;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  letter-spacing: 0.06em;
  color: #0b0b0c;
  background: var(--todo);
  border-radius: 4px;
}
.dt-count {
  margin-left: auto;
  font-size: 12px;
  color: var(--subtle);
}
.dt-card {
  position: absolute;
  left: 10px;
  right: 10px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 0 14px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--card);
  opacity: 0;
  transform: translateY(6px);
  transition:
    opacity 0.35s ease var(--delay),
    transform 0.35s ease var(--delay);
}
.dt-group.shown .dt-card {
  opacity: 1;
  transform: none;
}
.dt-title {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--fg);
}
.dt-snippet {
  font-size: 12.5px;
  line-height: 1.2;
  color: var(--muted);
  white-space: nowrap;
}
</style>
