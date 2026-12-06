<script setup lang="ts">
// Slide 4: background work cut off on purpose, drawn with the fiber tree and thread of
// FiberParentThread. Click 0: the request forks PollTimer.run with waitUntil and returns;
// the run is still on the request's thread a minute later. Click 1: we cut it
// (root: true), the run takes a new trace's colour, a dashed link ties it back to the
// request, and the code that does it fills the space the run moved out of.
import { useSlideContext } from "@slidev/client"
import { computed } from "vue"
import { backgroundOwnRoot } from "./fiberParent"
import FiberParentThread from "./FiberParentThread.vue"

const props = defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")
const s = computed(() => (live ? Math.min(props.step, 1) : 1))
</script>

<template>
  <div class="br" :class="{ still: !live, cut: s >= 1 }">
    <FiberParentThread :step="s" :tree="backgroundOwnRoot">
      <div class="br-warn">
        a 10 ms request<br>with a 60 s child
      </div>

      <div class="br-code mono">
        <div>Effect.<span class="f">withSpan</span>(name, {</div>
        <div class="br-line">
          <span>&nbsp;&nbsp;<b>root</b>: <span class="k">true</span>,</span>
          <span class="c">// a new trace</span>
        </div>
        <div class="br-line">
          <span>&nbsp;&nbsp;<b>links</b>: [{</span>
          <span class="c">// back to the cause</span>
        </div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;span: request,</div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;attributes: {}</div>
        <div>&nbsp;&nbsp;}]</div>
        <div>})</div>
      </div>

      <div class="br-link-label">link</div>
    </FiberParentThread>
  </div>
</template>

<style scoped>
.br.still * {
  transition: none !important;
}
.br-warn {
  position: absolute;
  left: 474px;
  top: 192px;
  font-family: "JetBrains Mono", monospace;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  color: #fbbf24;
  transition: opacity 0.4s ease;
}
.cut .br-warn {
  opacity: 0;
}
.br-code {
  position: absolute;
  left: 0;
  top: 170px;
  width: 440px;
  box-sizing: border-box;
  padding: 16px 22px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  font-size: 17px;
  line-height: 1.6;
  color: var(--fg-2);
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.5s ease;
}
.cut .br-code {
  opacity: 1;
  transition-delay: 1.1s;
}
.br-line > span:first-child {
  display: inline-block;
  min-width: 16ch;
}
.br-code b {
  color: #fbbf24;
  font-weight: 600;
}
.br-code .k {
  color: #c084fc;
}
.br-code .f {
  color: #60a5fa;
}
.br-code .c {
  color: var(--subtle);
}
.br-link-label {
  position: absolute;
  left: 586px;
  top: 92px;
  font-family: "JetBrains Mono", monospace;
  font-size: 14px;
  font-weight: 700;
  color: #fbbf24;
  opacity: 0;
  transition: opacity 0.5s ease;
}
.cut .br-link-label {
  opacity: 1;
  transition-delay: 1.1s;
}
</style>
