<script setup lang="ts">
// Problem 2: guessing at APIs. The agent thinks out loud about an API that is new in
// effect 4.2.0, then has four places to look. Each click animates in the next source; the last is
// the vendored repo, where the agent follows the API from its signature to the option,
// a test of exactly this case, and real usage. Paths and line numbers are from
// .repos/effect at 4.2.0.
import { onSlideEnter, onSlideLeave, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, ref } from "vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

const trace = [
  { file: "src/Effect.ts:15319", what: "the signature and its JSDoc" },
  { file: "src/Tracer.ts:294", what: "TraceOptions, the option itself" },
  { file: "test/Effect.test.ts:5288", what: "a test of exactly this case" },
  { file: "src/ai/Chat.ts:509", what: "how Effect uses it internally" }
]
const open = (i: number) => props.step > i // the thinking trace plays first, then one box per click

// The agent's thinking, typed out on arrival.
const THOUGHT =
  "The hot path is slow because every Effect.fn call captures a stack trace. Can I turn that off and still keep the span? I've never seen an option for it. Where can I check?"
const CPS = 55
const typed = ref(live ? 0 : THOUGHT.length)
const shown = computed(() => THOUGHT.slice(0, typed.value))
const thinking = computed(() => typed.value < THOUGHT.length)

let frame = 0
let startedAt = 0
const tick = (now: number) => {
  if (!startedAt) startedAt = now
  typed.value = Math.min(
    THOUGHT.length,
    Math.floor(((now - startedAt) / 1000 - 0.5) * CPS)
  )
  if (typed.value < THOUGHT.length) frame = requestAnimationFrame(tick)
}
const stop = () => {
  cancelAnimationFrame(frame)
  startedAt = 0
}
onSlideEnter(() => {
  if (!live) return
  stop()
  typed.value = props.step > 0 ? THOUGHT.length : 0 // only replay on a fresh arrival
  frame = requestAnimationFrame(tick)
})
onSlideLeave(stop)
onBeforeUnmount(stop)
</script>

<template>
  <div class="tr" :class="{ still: !live }">
    <div class="tr-think" :class="{ thinking }">
      <div class="tr-think-head mono">
        <i class="tr-think-dot"></i><span>Thinking</span>
      </div>
      <p class="tr-think-body">
        {{ shown }}<span v-if="thinking" class="tr-think-caret"></span>
      </p>
    </div>

    <div class="tr-cols">
      <div class="tr-col" :class="{ open: open(0) }">
        <div class="tr-col-head mono">
          <span>Docs</span><span>written for humans</span>
        </div>
        <div class="tr-card tr-docs">
          <div class="tr-docs-crumbs mono">effect / Effect / fn</div>
          <div class="tr-docs-title">
            <span class="mono">Effect.fn</span><span class="tr-docs-since mono"
            >since 3.11.0</span>
          </div>
          <code class="tr-docs-sig">fn(name, options?)(body, ...)</code>
          <p class="tr-docs-prose">
            Each call captures its call-site stack, which is costly on hot
            paths. Pass
            <code>captureStackTrace: false</code> to skip it.
          </p>
        </div>
      </div>

      <div class="tr-col" :class="{ open: open(1) }">
        <div class="tr-col-head mono">
          <span>Web fetch</span><span>isolated snippets</span>
        </div>
        <div class="tr-card tr-fetch mono">
          <div class="tr-fetch-call"><i></i>Fetch(example.dev/fn-tips)</div>
          <div class="tr-fetch-meta">200 · converted to markdown</div>
          <div class="tr-fetch-body">
            <span class="tr-fetch-dim">…ever since we moved to</span>
            <span class="tr-fetch-h">## Tracing tips</span>
            <span>Pass options to Effect.fn:</span>
            <span class="tr-fetch-code">{ captureStackTrace: false }</span>
            <span class="tr-fetch-dim">This also helps when y…</span>
            <span class="tr-fetch-cut">[content truncated]</span>
          </div>
        </div>
      </div>

      <div class="tr-col" :class="{ open: open(2) }">
        <div class="tr-col-head mono">
          <span>node_modules</span><span>gitignored</span>
        </div>
        <div class="tr-card tr-skipped">
          <div class="tr-tree mono">
            <span>node_modules/effect/</span>
            <span>&nbsp;&nbsp;dist/Effect.js</span>
            <span>&nbsp;&nbsp;src/Effect.ts</span>
            <span class="tr-none">&nbsp;&nbsp;no tests</span>
          </div>
          <span class="tr-stamp mono">skipped</span>
        </div>
      </div>

      <div class="tr-col win" :class="{ open: open(3) }">
        <div class="tr-col-head mono">
          <span>.repos/effect</span><span>the real repo</span>
        </div>
        <div class="tr-card">
          <ol class="tr-trace">
            <li v-for="(t, i) in trace" :key="t.file" :style="{ '--i': i }">
              <span class="tr-file mono">{{ t.file }}</span>
              <span class="tr-what">{{ t.what }}</span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tr {
  margin-top: 36px;
}
.tr.still * {
  transition: none !important;
  animation: none !important;
}
/* An agent's thinking trace: a quiet label, then muted italic reasoning beside a rule. */
.tr-think {
  max-width: 900px;
}
.tr-think-head {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.tr-think-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--brand);
  transform: rotate(45deg);
}
.thinking .tr-think-dot {
  animation: tr-pulse 1s ease-in-out infinite;
}
.thinking .tr-think-head span {
  background: linear-gradient(
    90deg,
    var(--subtle) 0%,
    var(--fg) 50%,
    var(--subtle) 100%
  );
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: tr-shimmer 1.6s linear infinite;
}
@keyframes tr-pulse {
  50% {
    opacity: 0.3;
    transform: rotate(45deg) scale(0.7);
  }
}
@keyframes tr-shimmer {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -100% 0;
  }
}
.tr .tr-think-body {
  margin: 8px 0 0 3px;
  padding-left: 16px;
  min-height: 2.9em;
  border-left: 2px solid var(--border-strong);
  font-size: 18px;
  font-style: italic;
  line-height: 1.45;
  color: var(--muted);
}
.tr-think-caret {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.12em;
  background: var(--muted);
  animation: tr-blink 0.9s steps(1) infinite;
}
@keyframes tr-blink {
  50% {
    opacity: 0;
  }
}
.tr-cols {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  margin-top: 40px;
}
.tr-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  opacity: 0;
  transform: translateY(24px) scale(0.96);
  transition:
    opacity 0.45s ease,
    transform 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.15);
}
.tr-col.open {
  opacity: 1;
  transform: none;
}
.tr-col-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tr-col-head span:first-child {
  font-size: 17px;
  font-weight: 600;
  color: var(--fg);
}
.tr-col-head span:last-child {
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--subtle);
}
.win .tr-col-head span:first-child,
.win .tr-col-head span:last-child {
  color: var(--brand);
}
.tr-card {
  position: relative;
  height: 210px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  overflow: hidden;
}
.win .tr-card {
  border-color: color-mix(in srgb, var(--brand) 45%, var(--border));
  background: color-mix(in srgb, var(--brand) 5%, var(--card));
}
/* Docs: a page from an API reference site. */
.tr-docs {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #fafafa;
  border-color: #e4e4e7;
}
.tr-docs-crumbs {
  font-size: 11px;
  color: #71717a;
}
.tr-docs-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tr-docs-title span:first-child {
  font-size: 18px;
  font-weight: 700;
  color: #18181b;
}
.tr-docs-since {
  padding: 1px 6px;
  font-size: 10px;
  border-radius: 4px;
  color: #047857;
  background: #d1fae5;
}
.tr .tr-docs-sig {
  padding: 4px 8px;
  font-size: 11.5px;
  border-radius: 5px;
  color: #3f3f46;
  background: #f4f4f5;
  border: 1px solid #e4e4e7;
}
.tr .tr-docs-prose {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: #3f3f46;
}
.tr .tr-docs-prose code {
  padding: 0 3px;
  font-size: 11.5px;
  color: #18181b;
  background: #f4f4f5;
}
/* Web fetch: what a fetch tool hands back, a page flattened to markdown, in pieces. */
.tr-fetch {
  display: flex;
  flex-direction: column;
  font-size: 12px;
  background: var(--bg);
}
.tr-fetch-call {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tr-fetch-call i {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--brand);
}
.tr-fetch-meta {
  margin: 2px 0 10px 15px;
  font-size: 11px;
  color: var(--subtle);
}
.tr-fetch-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-left: 15px;
  padding-left: 10px;
  border-left: 1px solid var(--border-strong);
  color: var(--fg-2);
  line-height: 1.35;
}
.tr-fetch-dim {
  color: var(--subtle);
}
.tr-fetch-h {
  color: var(--muted);
}
.tr-fetch-code {
  color: #86efac;
}
.tr-fetch-cut {
  margin-top: 2px;
  font-style: italic;
  color: #fbbf24;
}
.tr-tree {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13.5px;
  color: var(--muted);
  opacity: 0.6;
}
.tr-none {
  color: var(--subtle);
  font-style: italic;
}
.tr-stamp {
  position: absolute;
  right: 14px;
  bottom: 18px;
  padding: 4px 12px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #f87171;
  border: 2px solid #f87171;
  border-radius: 6px;
  transform: rotate(-8deg) scale(1.4);
  opacity: 0;
  transition:
    opacity 0.2s ease 0.6s,
    transform 0.3s cubic-bezier(0.3, 1.6, 0.5, 1) 0.6s;
}
.open .tr-stamp {
  opacity: 1;
  transform: rotate(-8deg);
}
.tr .tr-trace {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
/* The agent hops from file to file: each stop lights in turn, joined by the trace line. */
.tr .tr-trace li {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin: 0;
  padding: 4px 0 4px 18px;
  line-height: 1.3;
  opacity: 0.25;
  transition: opacity 0.35s ease;
  transition-delay: calc(0.5s + var(--i) * 0.45s);
}
.tr-trace li::before {
  content: "";
  position: absolute;
  left: 2px;
  top: 10px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: 0 0 8px var(--brand);
}
.tr-trace li + li::after {
  content: "";
  position: absolute;
  left: 5px;
  top: -14px;
  width: 2px;
  height: 22px;
  background: color-mix(in srgb, var(--brand) 50%, transparent);
}
.open .tr-trace li {
  opacity: 1;
}
.tr-file {
  font-size: 13px;
  color: var(--fg);
}
.tr-what {
  font-size: 13px;
  color: var(--muted);
}
</style>
