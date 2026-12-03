<!--
  <JoinQr theme="dark" />

  Shows the Workshop's live join QR code in a Slidev slide, using the Embed
  Key entered on the setup slide (`<WorkshopSetup>`). In overview, preview, or
  print/PDF mode, or without a key, the Join Code is never loaded.
-->
<script setup lang="ts">
import { onSlideEnter, onSlideLeave, useIsSlideActive, useNav, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { shouldActivatePoll } from "./livePollActivation"
import { appOrigin, embedKey } from "./workshopDeck"

const props = defineProps<{
  /** Optional theme passed to the embed ("dark" keeps the iframe background transparent). */
  theme?: "light" | "dark"
}>()

const RETRY_MS = 1500
const MAX_ATTEMPTS = 5

const src = appOrigin === null ? null : `${appOrigin}/embed/join${props.theme === "dark" ? "?theme=dark" : ""}`

const { $renderContext } = useSlideContext()
const { isPrintMode } = useNav()
const isSlideActive = useIsSlideActive()
const live = computed(() => shouldActivatePoll({ renderContext: $renderContext.value, printMode: isPrintMode.value }))

const iframe = ref<HTMLIFrameElement>()
const error = ref<string | null>(null)
const notice = computed(() => {
  if (appOrigin === null) return "Set workshopApp in the deck's headmatter."
  if (embedKey.value === null) return "No Embed Key yet. Enter it on the setup slide."
  return error.value
})

let loaded = false
let wanted = false
let attempts = 0
let retry: ReturnType<typeof setTimeout> | undefined

onSlideEnter(() => {
  if (!live.value) return
  wanted = true
  attempts = 0
  send()
})

onSlideLeave(() => {
  wanted = false
  clearTimeout(retry)
})

function onLoad() {
  loaded = true
  if (live.value && isSlideActive.value) {
    wanted = true
    attempts = 0
  }
  send()
}

function send() {
  clearTimeout(retry)
  if (!wanted || !loaded || embedKey.value === null || attempts >= MAX_ATTEMPTS) return
  attempts++
  iframe.value?.contentWindow?.postMessage({ type: "workshop:join-info", embedKey: embedKey.value }, appOrigin!)
  retry = setTimeout(send, RETRY_MS)
}

function onMessage(event: MessageEvent) {
  if (event.origin !== appOrigin || event.source !== iframe.value?.contentWindow) return
  const data = event.data
  if (data?.type !== "workshop:result" || data.request !== "workshop:join-info") return
  wanted = false
  clearTimeout(retry)
  error.value = data.ok ? null : (data.error ?? "The Join Code couldn't be loaded.")
}

// A key saved on the setup slide in another window arrives here too.
watch(embedKey, (key) => {
  error.value = null
  if (key !== null && live.value && isSlideActive.value) {
    wanted = true
    attempts = 0
    send()
  }
})

onMounted(() => {
  window.addEventListener("message", onMessage)
})

onBeforeUnmount(() => {
  clearTimeout(retry)
  window.removeEventListener("message", onMessage)
})
</script>

<template>
  <div class="join-qr">
    <iframe v-if="src !== null" ref="iframe" :src="src" title="Workshop join QR code" @load="onLoad" />
    <p v-if="live && notice !== null" class="join-qr-notice">{{ notice }}</p>
  </div>
</template>

<style scoped>
.join-qr {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 220px;
}

.join-qr iframe {
  width: 100%;
  height: 100%;
  min-height: 220px;
  border: 0;
  background: transparent;
}

.join-qr-notice {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  left: 0.5rem;
  margin: 0;
  padding: 0.375rem 0.5rem;
  border-radius: 0.375rem;
  background: rgb(0 0 0 / 0.82);
  color: white;
  font-size: 0.75rem;
  text-align: center;
}
</style>
