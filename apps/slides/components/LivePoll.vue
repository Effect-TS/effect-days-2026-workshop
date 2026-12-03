<!--
  <LivePoll :poll="2" theme="dark" />

  Shows the 2nd Poll of the deck's Presentation (chosen on the setup slide,
  `<WorkshopSetup>`) and makes it the Active Poll when the slide is reached in
  the play or presenter view (ADR 0005). See README.md.
-->
<script setup lang="ts">
import { onSlideEnter, onSlideLeave, useIsSlideActive, useNav, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { pollAtPosition } from "./deckPolls"
import { shouldActivatePoll } from "./livePollActivation"
import { appOrigin, embedKey, loadError, loadPresentations, presentationId, presentations } from "./workshopDeck"

const props = defineProps<{
  /** The Poll's position in the Presentation, counting from 1, as ordered on the Dashboard. */
  poll: number | string
  /** Optional theme passed to the embed ("dark" keeps the iframe background transparent). */
  theme?: "light" | "dark"
}>()

const RETRY_MS = 1500
const MAX_ATTEMPTS = 5

const { $renderContext } = useSlideContext()
const { isPrintMode } = useNav()
const isSlideActive = useIsSlideActive()
const live = computed(() => shouldActivatePoll({ renderContext: $renderContext.value, printMode: isPrintMode.value }))

const lookup = computed(() =>
  presentations.value === null || presentationId.value === null
    ? null
    : pollAtPosition(presentations.value, presentationId.value, Number(props.poll))
)
const src = computed(() =>
  appOrigin !== null && lookup.value?._tag === "Found"
    ? `${appOrigin}/embed/polls/${lookup.value.pollId}${props.theme === "dark" ? "?theme=dark" : ""}`
    : null
)
const notice = computed(() => {
  if (appOrigin === null) return "Set workshopApp in the deck's headmatter."
  if (embedKey.value === null) return "No Embed Key yet. Enter it on the setup slide."
  if (loadError.value !== null) return loadError.value
  if (presentationId.value === null) return "No Presentation chosen yet. Pick one on the setup slide."
  if (lookup.value?._tag === "NoPresentation")
    return "The chosen Presentation is gone. Pick another on the setup slide."
  if (lookup.value?._tag === "NoPoll")
    return `Poll ${props.poll} not found: the Presentation has ${lookup.value.pollCount}.`
  return null
})

const iframe = ref<HTMLIFrameElement>()
const error = ref<string | null>(null)

let loaded = false
let wanted = false
let attempts = 0
let retry: ReturnType<typeof setTimeout> | undefined

onSlideEnter(async () => {
  if (!live.value) return
  // Pick up any reordering on the Dashboard before activating.
  await loadPresentations()
  if (!isSlideActive.value) return
  wanted = true
  attempts = 0
  send()
})

onSlideLeave(() => {
  wanted = false
  clearTimeout(retry)
})

// Sync, so a message is never sent to an iframe that is about to load another Poll.
watch(
  src,
  () => {
    loaded = false
    error.value = null
  },
  { flush: "sync" }
)

function onLoad() {
  loaded = true
  // The iframe may load after the slide was entered: once the Presentations load, or when its Poll moved.
  if (live.value && isSlideActive.value) {
    wanted = true
    attempts = 0
  }
  send()
}

/**
 * Posts the activate message until the Embed answers. The Embed may still be
 * starting when the iframe loads; activation is idempotent, so resending is safe.
 */
function send() {
  clearTimeout(retry)
  if (!wanted || !loaded || embedKey.value === null || src.value === null || attempts >= MAX_ATTEMPTS) return
  attempts++
  iframe.value?.contentWindow?.postMessage({ type: "workshop:activate", embedKey: embedKey.value }, appOrigin!)
  retry = setTimeout(send, RETRY_MS)
}

function onMessage(event: MessageEvent) {
  if (event.origin !== appOrigin || event.source !== iframe.value?.contentWindow) return
  const data = event.data
  if (data?.type !== "workshop:result" || data.request !== "workshop:activate") return
  wanted = false
  clearTimeout(retry)
  error.value = data.ok ? null : (data.error ?? "The Poll couldn't be activated.")
}

onMounted(() => {
  window.addEventListener("message", onMessage)
  if (presentations.value === null) void loadPresentations()
})

onBeforeUnmount(() => {
  clearTimeout(retry)
  window.removeEventListener("message", onMessage)
})
</script>

<template>
  <div class="live-poll">
    <iframe v-if="src !== null" ref="iframe" :src="src" title="Live Poll results" @load="onLoad" />
    <p v-if="live && (notice ?? error) !== null" class="live-poll-notice">{{ notice ?? error }}</p>
  </div>
</template>

<style scoped>
.live-poll {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 20rem;
}

.live-poll iframe {
  width: 100%;
  height: 100%;
  min-height: 20rem;
  border: 0;
}

.live-poll-notice {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  margin: 0;
  padding: 0.375rem 0.5rem;
  border-radius: 0.375rem;
  background: rgb(0 0 0 / 0.75);
  color: white;
  font-size: 0.75rem;
}
</style>
