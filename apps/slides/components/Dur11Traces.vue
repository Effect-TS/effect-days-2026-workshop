<script setup lang="ts">
// Lecture 4, slide 11, the trace step of the agent loop: Exercise 2's trace above the workflow's trace, in the
// TraceWaterfall style. Both runs hit the same cold receiver, so both first attempts
// time out after the receiver stored the results. Before, the retry is a second,
// unrelated call. After, each attempt is a DeliverResults span with the same key.
// step 0: the Exercise 2 trace · 1: the workflow's spans up to the snapshot
// 2: DeliverResults with its key and the two attempts
// The after trace follows a real run of the workflow (Exercise 3 solution: PollTimer.run
// keeps its root span and TimedPoll.execute sits under it) on WorkflowEngine.layerMemory with a
// durable TimeLimit (inMemoryThreshold: 0) and Activity.retry, traced with a recording
// tracer: the run suspends at the sleep, and the resumed run nests under the clock's
// WorkflowEngine.deferredDone span and replays ActivatePoll from the journal in 0 ms.
// Each retry attempt is its own DeliverResults span, carrying the same key. Trimmed:
// the replayed scheduleClock, the deferredResult spans and the retry's own 1 s sleep
// (Activity.retry/DeliverResults/1) are left out. executionId and key are the real values
// for pollId 42.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const colors = {
  run: "var(--brand)",
  room: "#60a5fa",
  sink: "#f472b6",
  clock: "#fbbf24",
  error: "#f87171"
} as const

interface Span {
  readonly at: number
  readonly name: string
  readonly color: keyof typeof colors
  readonly depth: 0 | 1 | 2 | 3 | 4 | 5
  // Not to scale: position and width as a percentage of the lane.
  readonly x: number
  readonly w: number
  readonly label?: string
  readonly tag?: string
  readonly error?: boolean
  readonly replay?: boolean
  // Put the tag to the right of the bar instead of the left.
  readonly after?: boolean
}

interface Trace {
  readonly at: number
  readonly title: string
  readonly source: string
  readonly attr: readonly [string, string]
  readonly wait: {
    readonly x: number
    readonly w: number
    readonly name: string
    readonly note: string
  }
  readonly spans: ReadonlyArray<Span>
}

const traces: ReadonlyArray<Trace> = [
  {
    at: 0,
    title: "PollTimer.run",
    source: "Exercise 2",
    attr: ["workshop.poll.id", "42"],
    wait: { x: 9, w: 29, name: "Effect.sleep", note: "no span" },
    spans: [
      { at: 0, name: "PollTimer.run", color: "run", depth: 0, x: 0, w: 100 },
      {
        at: 0,
        name: "WorkshopRoom.activatePoll",
        color: "room",
        depth: 1,
        x: 1,
        w: 7
      },
      {
        at: 0,
        name: "WorkshopRoom.closePoll",
        color: "room",
        depth: 1,
        x: 39,
        w: 7
      },
      {
        at: 0,
        name: "WorkshopRoom.getResults",
        color: "room",
        depth: 1,
        x: 47,
        w: 6
      },
      {
        at: 0,
        name: "ResultsSink.deliver",
        color: "error",
        depth: 1,
        x: 55,
        w: 22,
        label: "timeout 1 s",
        tag: "✕",
        error: true
      },
      {
        at: 0,
        name: "ResultsSink.deliver",
        color: "sink",
        depth: 1,
        x: 86,
        w: 12,
        tag: "retry 1"
      }
    ]
  },
  {
    at: 1,
    title: "PollTimer.run",
    source: "Workflow",
    attr: ["executionId", "d91da054…"],
    wait: { x: 12, w: 26, name: "DurableClock.sleep", note: "TimeLimit" },
    spans: [
      { at: 1, name: "PollTimer.run", color: "run", depth: 0, x: 0, w: 100 },
      {
        at: 1,
        name: "TimedPoll.execute",
        color: "run",
        depth: 1,
        x: 0.5,
        w: 99
      },
      { at: 1, name: "ActivatePoll", color: "room", depth: 2, x: 1, w: 7 },
      {
        at: 1,
        name: "WorkflowEngine.scheduleClock",
        color: "clock",
        depth: 2,
        x: 8.5,
        w: 3
      },
      {
        at: 1,
        name: "WorkflowEngine.deferredDone",
        color: "clock",
        depth: 3,
        x: 38,
        w: 61,
        label: "TimeLimit fired · run resumes"
      },
      {
        at: 1,
        name: "ActivatePoll",
        color: "room",
        depth: 4,
        x: 38.5,
        w: 1,
        tag: "replayed · 0 ms",
        replay: true,
        after: true
      },
      { at: 1, name: "ClosePoll", color: "room", depth: 4, x: 40, w: 6 },
      { at: 1, name: "SnapshotResults", color: "room", depth: 4, x: 47, w: 6 },
      {
        at: 2,
        name: "DeliverResults",
        color: "error",
        depth: 4,
        x: 54,
        w: 22,
        label: "key 458ea40d…",
        tag: "✕",
        error: true
      },
      {
        at: 2,
        name: "ResultsSink.deliver",
        color: "error",
        depth: 5,
        x: 55,
        w: 20,
        label: "timeout 1 s",
        error: true
      },
      {
        at: 2,
        name: "DeliverResults",
        color: "sink",
        depth: 4,
        x: 80,
        w: 19,
        label: "key 458ea40d…",
        tag: "retry"
      },
      {
        at: 2,
        name: "ResultsSink.deliver",
        color: "sink",
        depth: 5,
        x: 81,
        w: 10
      }
    ]
  }
]

const pct = (n: number) => `${n}%`
</script>

<template>
  <div class="tw" :class="{ still: !live }">
    <section
      v-for="trace in traces"
      :key="trace.title"
      class="tw-trace"
      :class="{ shown: step >= trace.at }"
    >
      <header class="tw-head">
        <div class="tw-title mono">
          <span class="tw-source">{{ trace.source }}</span>
          <span class="tw-dot" :style="{ background: colors.run }"></span>
          {{ trace.title }}
          <span class="tw-attr">{{ trace.attr[0] }} <b>{{
              trace.attr[1]
            }}</b></span>
        </div>
      </header>

      <div class="tw-grid">
        <template v-for="(span, i) in trace.spans" :key="i">
          <div
            class="tw-name mono"
            :class="[`depth-${span.depth}`, { shown: step >= span.at }]"
          >
            <i class="tw-guide" v-if="span.depth > 0"></i>
            <span
              class="tw-dot"
              :style="{ background: colors[span.color] }"
            ></span>
            {{ span.name }}
          </div>
          <div class="tw-lane" :class="{ shown: step >= span.at }">
            <div
              class="tw-bar"
              :style="{ left: pct(span.x), width: pct(span.w), background: colors[span.color] }"
            >
              <span v-if="span.label" class="tw-label mono">{{
                span.label
              }}</span>
              <span
                v-if="span.tag"
                class="tw-tag mono"
                :class="{ error: span.error, replay: span.replay, after: span.after }"
              >{{ span.tag }}</span>
            </div>
          </div>
        </template>

        <div
          class="tw-wait"
          :class="{ shown: step >= trace.at }"
          :style="{
            left: `calc(var(--pad) + var(--names) + var(--lane) * ${trace.wait.x / 100})`,
            width: `calc(var(--lane) * ${trace.wait.w / 100})`
          }"
        >
          <div class="tw-wait-label mono">
            <b>{{ trace.wait.name }}</b>
            <span>{{ trace.wait.note }}</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.tw {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tw.still * {
  transition: none !important;
}
.tw-trace {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
  opacity: 0.35;
  transition: opacity 0.4s ease;
}
.tw-trace.shown {
  opacity: 1;
}
.tw-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 18px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.tw-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  font-weight: 600;
  color: var(--fg);
}
.tw-source {
  min-width: 92px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--muted);
}
.tw-attr {
  margin-left: 8px;
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 400;
  color: var(--muted);
  border: 1px solid var(--border-strong);
  border-radius: 6px;
}
.tw-attr b {
  font-weight: 600;
  color: var(--fg);
}
.tw-grid {
  /* Lane width: the grid minus its side padding, the names and the webhook column. */
  --pad: 18px;
  --names: 300px;
  --row: 20px;
  --colhead: 6px;
  --lane: calc(100% - 2 * var(--pad) - var(--names));
  position: relative;
  display: grid;
  grid-template-columns: var(--names) 1fr;
  padding: calc(2px + var(--colhead)) var(--pad) 6px;
}
.tw-name {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  height: var(--row);
  font-size: 14px;
  color: var(--fg-2);
  opacity: 0.15;
  transition: opacity 0.4s ease;
}
.tw-name.depth-1 {
  padding-left: 22px;
}
.tw-name.depth-2 {
  padding-left: 44px;
}
.tw-guide {
  position: absolute;
  top: calc(var(--row) / -2 + 2px);
  width: 13px;
  height: calc(var(--row) - 2px);
  border-left: 1px solid var(--border-strong);
  border-bottom: 1px solid var(--border-strong);
  border-bottom-left-radius: 5px;
}
.depth-1 .tw-guide {
  left: 3px;
}
.depth-2 .tw-guide {
  left: 25px;
}
.tw-name.depth-3 {
  padding-left: 66px;
}
.tw-name.depth-4 {
  padding-left: 88px;
}
.depth-3 .tw-guide {
  left: 47px;
}
.depth-4 .tw-guide {
  left: 69px;
}
.tw-name.depth-5 {
  padding-left: 110px;
}
.depth-5 .tw-guide {
  left: 91px;
}
.tw-dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.tw-name.shown,
.tw-lane.shown {
  opacity: 1;
}
.tw-lane {
  position: relative;
  height: var(--row);
  opacity: 0.15;
  transition: opacity 0.4s ease;
}
.tw-bar {
  position: absolute;
  top: calc(var(--row) / 2 - 8px);
  height: 16px;
  border-radius: 4px;
  transform-origin: left;
  transform: scaleX(0);
  transition: transform 0.6s cubic-bezier(0.65, 0, 0.35, 1);
}
.tw-lane.shown .tw-bar {
  transform: none;
}
.tw-label {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  color: #0b0b0c;
  white-space: nowrap;
}
.tw-tag {
  position: absolute;
  right: calc(100% + 8px);
  top: 50%;
  transform: translateY(-50%);
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
  color: #f472b6;
}
.tw-tag.error {
  color: #f87171;
}
.tw-tag.after {
  right: auto;
  left: calc(100% + 8px);
}
.tw-tag.replay {
  font-weight: 500;
  color: var(--muted);
}
.tw-wait {
  position: absolute;
  top: calc(2px + var(--colhead) + var(--row));
  bottom: 8px;
  border-left: 1px dashed #fbbf24;
  border-right: 1px dashed #fbbf24;
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, #fbbf24 10%, transparent) 0 10px,
    transparent 10px 20px
  );
  display: grid;
  place-items: start center;
  padding-top: 4px;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.5s ease;
}
.tw-wait.shown {
  opacity: 1;
}
.tw-wait-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 10px;
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, #fbbf24 40%, transparent);
  border-radius: 8px;
  background: var(--bg);
}
.tw-wait-label b {
  font-size: 12px;
  color: #fbbf24;
}
.tw-wait-label span {
  font-size: 12px;
  color: var(--muted);
}
</style>
