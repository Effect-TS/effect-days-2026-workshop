<!--
  <LivePoll app="https://polls.example.com" :poll="12" />

  Shows a Poll's Embed in a Slidev slide and makes the Poll active when the
  slide is reached in the play or presenter view (ADR 0005). See README.md.
-->
<script setup lang="ts">
import { onSlideEnter, onSlideLeave, useIsSlideActive, useNav, useSlideContext } from "@slidev/client"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { shouldActivatePoll } from "./livePollActivation"

const props = defineProps<{
  /** The polling app's URL, e.g. "https://polls.example.com". */
  app: string
  /** The Poll id, as shown in the Dashboard's snippet. */
  poll: number | string
}>()

const RETRY_MS = 1500
const MAX_ATTEMPTS = 5

const appOrigin = new URL(props.app).origin
const src = `${appOrigin}/embed/polls/${props.poll}`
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
  send()
}

/**
 * Posts the activate message until the Embed answers. The Embed may still be
 * starting when the iframe loads; activation is idempotent, so resending is safe.
 */
function send() {
  clearTimeout(retry)
  if (!wanted || !loaded || embedKey.value === null || attempts >= MAX_ATTEMPTS) return
  attempts++
  iframe.value?.contentWindow?.postMessage({ type: "workshop:activate", embedKey: embedKey.value }, appOrigin)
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

function onStorage(event: StorageEvent) {
  if (event.key === storageKey) embedKey.value = event.newValue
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
  <div class="live-poll">
    <iframe ref="iframe" :src="src" title="Live Poll results" @load="onLoad" />
    <form v-if="live && embedKey === null" class="live-poll-key" @submit.prevent="saveKey">
      <label>
        Embed Key
        <input v-model="draft" type="password" autocomplete="off" placeholder="ek_…" />
      </label>
      <button type="submit">Save</button>
    </form>
    <p v-else-if="live && error !== null" class="live-poll-error">
      {{ error }}
      <button type="button" @click="forgetKey">Change Embed Key</button>
    </p>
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

.live-poll-key,
.live-poll-error {
  position: absolute;
  right: 0.5rem;
  bottom: 0.5rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.375rem 0.5rem;
  border-radius: 0.375rem;
  background: rgb(0 0 0 / 0.75);
  color: white;
  font-size: 0.75rem;
}

.live-poll-key input {
  margin-left: 0.25rem;
  padding: 0.125rem 0.25rem;
  border: 1px solid rgb(255 255 255 / 0.5);
  border-radius: 0.25rem;
  background: transparent;
  color: inherit;
}

.live-poll-key button,
.live-poll-error button {
  padding: 0.125rem 0.5rem;
  border: 1px solid rgb(255 255 255 / 0.5);
  border-radius: 0.25rem;
  color: inherit;
}
</style>
