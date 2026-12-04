<script setup lang="ts">
// The agent's loop as three terminal panes: the metric that shows the imbalance, the
// trace query that finds the runs behind it, and the logs of one of those runs. Pane n
// fills in at click n; until then only its title bar shows, so the plan reads up front.
// `compact` is the narrower, smaller-type version that AgentLoopCombined sits beside
// its zoom.
import { useSlideContext } from "@slidev/client"
import { panes, segments } from "./AgentLoopData"

const props = withDefaults(defineProps<{ step: number; compact?: boolean }>(), {
  compact: false
})
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const shown = (i: number) => !live || props.step >= i + 1
const current = (i: number) => live && props.step === i + 1
</script>

<template>
  <div class="alp" :class="{ still: !live, compact }">
    <section
      v-for="(pane, i) in panes"
      :key="pane.kind"
      class="alp-pane"
      :class="[pane.kind, { shown: shown(i), current: current(i) }]"
    >
      <header class="alp-bar">
        <span class="alp-dots"><i></i><i></i><i></i></span>
        <span class="alp-title">
          <b>{{ i + 1 }}</b> {{ pane.kind }} <span>· {{ pane.lang }}</span>
        </span>
        <span class="alp-finding">{{ pane.finding }}</span>
      </header>
      <div class="alp-body">
        <div
          v-for="(line, j) in pane.command"
          :key="`c${j}`"
          class="alp-line alp-cmd"
        >
          <span class="alp-prompt">{{ j === 0 ? "$" : " " }}</span><template
            v-for="(seg, k) in segments(line)"
            :key="k"
          ><span :class="seg.cls">{{ seg.text }}</span></template>
        </div>
        <div
          v-for="(line, j) in pane.output"
          :key="`o${j}`"
          class="alp-line alp-out"
          :class="{ head: j === 0 }"
        >
          <template v-for="(seg, k) in segments(line)" :key="k"><span
              :class="seg.cls"
            >{{ seg.text }}</span></template>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.alp {
  --fs: 14px;
  --c-ok: var(--brand);
  --c-bad: #f87171;
  --c-id: #fbbf24;
  --c-dup: #f472b6;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.alp.compact {
  --fs: 12px;
  gap: 8px;
}
.alp.still * {
  transition: none !important;
}
.alp-pane {
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: #111113;
  overflow: hidden;
  transition: border-color 0.4s ease, box-shadow 0.4s ease;
}
.alp-pane.current {
  border-color: color-mix(in srgb, var(--brand) 55%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 12%, transparent);
}
.alp-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 5px 14px;
  border-bottom: 1px solid var(--border);
  font-family: "JetBrains Mono", monospace;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--subtle);
}
.alp-dots {
  display: flex;
  gap: 6px;
}
.alp-dots i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--border-strong);
}
.alp-title {
  text-transform: uppercase;
  color: var(--muted);
}
.alp-title b {
  color: var(--brand);
  font-weight: 700;
}
.alp-title span {
  color: var(--subtle);
}
.alp-finding {
  margin-left: auto;
  color: var(--fg-2);
  opacity: 0;
  transition: opacity 0.4s ease 0.5s;
}
.alp-pane.shown .alp-finding {
  opacity: 1;
}
.alp-body {
  max-height: 0;
  padding: 0 16px;
  font-family: "JetBrains Mono", monospace;
  font-size: var(--fs);
  line-height: 1.32;
  white-space: pre;
  opacity: 0;
  transition: max-height 0.5s ease, padding 0.5s ease, opacity 0.4s ease;
}
.alp-pane.shown .alp-body {
  max-height: 200px;
  padding: 6px 16px 7px;
  opacity: 1;
}
.alp-cmd {
  color: var(--fg);
}
.alp-prompt {
  color: var(--brand);
  margin-right: 1ch;
}
.alp-out {
  color: var(--muted);
}
.alp-out.head {
  margin-top: 3px;
  color: var(--subtle);
}
.ok,
.bad,
.id,
.dup {
  border-radius: 3px;
  font-weight: 700;
}
.ok {
  color: var(--c-ok);
}
.bad {
  color: var(--c-bad);
}
.id {
  color: var(--c-id);
}
.dup {
  color: var(--c-dup);
}
</style>
