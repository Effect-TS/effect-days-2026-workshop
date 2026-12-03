<!--
  <JoinQr app="https://workshop.effect.website" theme="dark" />

  Shows the Workshop's live join QR code in a Slidev slide, reusing the same
  Embed Key stored in localStorage by <LivePoll>. In overview, preview, or
  print/PDF mode, or without a key, the Join Code is never loaded.
-->
<script setup lang="ts">
import { onSlideEnter, onSlideLeave, useIsSlideActive, useNav, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { shouldActivatePoll } from "./livePollActivation"

const props = defineProps<{
  /** The polling app's URL, e.g. "https://workshop.effect.website". */
  app: string
  /** Optional theme passed to the embed ("dark" keeps the iframe background transparent). */
  theme?: "light" | "dark"
}>()

const RETRY_MS = 1500
const MAX_ATTEMPTS = 5

const appOrigin = new URL(props.app).origin
const src = props.theme === "dark" ? `${appOrigin}/embed/join?theme=dark` : `${appOrigin}/embed/join`
const storageKey = `workshop:embed-key:${appOrigin}`

const { $renderContext } = useSlideContext()
const { isPrintMode } = useNav()
const isSlideActive = useIsSlideActive()
const live = computed(() => shouldActivatePoll({ renderContext: $renderContext.value, printMode: isPrintMode.value }))

const iframe = ref<HTMLIFrameElement>()
const embedKey = ref(readKey())
const draft = ref("")
const error = ref<string | null>(null)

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
  iframe.value?.contentWindow?.postMessage({ type: "workshop:join-info", embedKey: embedKey.value }, appOrigin)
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

function onStorage(event: StorageEvent) {
  if (event.key !== storageKey) return
  embedKey.value = event.newValue
  if (live.value && isSlideActive.value && embedKey.value !== null) {
    wanted = true
    attempts = 0
    send()
  }
}

function saveKey() {
  const key = draft.value.trim()
  if (key === "") return
  try {
    localStorage.setItem(storageKey, key)
  } catch {}
  embedKey.value = key
  draft.value = ""
  error.value = null
  if (live.value && isSlideActive.value) {
    wanted = true
    attempts = 0
    send()
  }
}

function forgetKey() {
  try {
    localStorage.removeItem(storageKey)
  } catch {}
  embedKey.value = null
  error.value = null
}

function readKey(): string | null {
  try {
    return localStorage.getItem(storageKey)
  } catch {
    return null
  }
}

onMounted(() => {
  window.addEventListener("message", onMessage)
  window.addEventListener("storage", onStorage)
})

onBeforeUnmount(() => {
  clearTimeout(retry)
  window.removeEventListener("message", onMessage)
  window.removeEventListener("storage", onStorage)
})
</script>

<template>
  <div class="join-qr">
    <iframe ref="iframe" :src="src" title="Workshop join QR code" @load="onLoad" />
    <form v-if="live && embedKey === null" class="join-qr-key" @submit.prevent="saveKey">
      <label>
        Embed Key
        <input v-model="draft" type="password" autocomplete="off" placeholder="ek_…" />
      </label>
      <button type="submit">Save</button>
    </form>
    <p v-else-if="live && error !== null" class="join-qr-error">
      {{ error }}
      <button type="button" @click="forgetKey">Change Embed Key</button>
    </p>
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

.join-qr-key,
.join-qr-error {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  left: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.375rem 0.5rem;
  border-radius: 0.375rem;
  background: rgb(0 0 0 / 0.82);
  color: white;
  font-size: 0.75rem;
}

.join-qr-key input {
  width: 7.5rem;
  margin-left: 0.25rem;
  padding: 0.125rem 0.25rem;
  border: 1px solid rgb(255 255 255 / 0.5);
  border-radius: 0.25rem;
  background: transparent;
  color: inherit;
}

.join-qr-key button,
.join-qr-error button {
  padding: 0.125rem 0.5rem;
  border: 1px solid rgb(255 255 255 / 0.5);
  border-radius: 0.25rem;
  color: inherit;
}
</style>
