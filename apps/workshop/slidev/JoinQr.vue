<!--
  <JoinQr />

  Shows the Workshop's live join QR code in a Slidev slide, reading the Join
  Code with the Embed Key entered on the setup slide (`<WorkshopSetup>`). In
  overview, preview, or print/PDF mode, or without a key, the Join Code is
  never loaded: only the app's host shows, so a published deck can't leak it.
-->
<script setup lang="ts">
import {
  onSlideEnter,
  useIsSlideActive,
  useNav,
  useSlideContext
} from "@slidev/client"
import { encode } from "uqr"
import { computed, ref, watch } from "vue"
import { shouldActivatePoll } from "./livePollActivation"
import { appOrigin, embedKey, joinUrl, loadJoinCode } from "./workshopDeck"

const { $renderContext } = useSlideContext()
const { isPrintMode } = useNav()
const isSlideActive = useIsSlideActive()
const live = computed(() =>
  shouldActivatePoll({
    renderContext: $renderContext.value,
    printMode: isPrintMode.value
  })
)

const joinCode = ref<string | null>(null)
const error = ref<string | null>(null)
const notice = computed(() => {
  if (appOrigin === null) return "Set workshopApp in the deck's headmatter."
  if (embedKey.value === null) {
    return "No Embed Key yet. Enter it on the setup slide."
  }
  return error.value
})

const host = appOrigin === null ? "" : new URL(appOrigin).host
const url = computed(
  () => (appOrigin === null || joinCode.value === null
    ? null
    : joinUrl(appOrigin, joinCode.value))
)
const qr = computed(() => {
  if (url.value === null) return null
  const { data, size } = encode(url.value, { ecc: "M", border: 2 })
  let path = ""
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`
    })
  )
  return { size, path }
})

let loading = 0

async function load() {
  if (!live.value || embedKey.value === null) return
  const request = ++loading
  const result = await loadJoinCode()
  if (request !== loading) return
  if ("joinCode" in result) {
    joinCode.value = result.joinCode
    error.value = null
  } else {
    joinCode.value = null
    error.value = result.error
  }
}

// Read it again on every visit: the Facilitator may have changed it.
onSlideEnter(() => void load())

// A key saved on the setup slide in another window arrives here too.
watch(embedKey, (key) => {
  error.value = null
  if (key === null) joinCode.value = null
  else if (isSlideActive.value) void load()
})
</script>

<template>
  <div class="join-qr">
    <template v-if="qr !== null && url !== null">
      <svg
        class="join-qr-code"
        :viewBox="`0 0 ${qr.size} ${qr.size}`"
        role="img"
        :aria-label="`QR code for ${url}`"
        shape-rendering="crispEdges"
      >
        <rect :width="qr.size" :height="qr.size" fill="#ffffff" />
        <path :d="qr.path" fill="#000000" />
      </svg>
      <p class="join-qr-url">{{ url.replace(/^https?:\/\//, "") }}</p>
    </template>
    <div v-else class="join-qr-placeholder">{{ host }}</div>
    <p v-if="live && notice !== null" class="join-qr-notice">{{ notice }}</p>
  </div>
</template>

<style scoped>
.join-qr {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.join-qr-code {
  flex: 1;
  min-height: 0;
  max-width: 100%;
  aspect-ratio: 1 / 1;
  display: block;
  border-radius: 12px;
}

.join-qr-url {
  margin: 0;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 14px;
  text-align: center;
  overflow-wrap: anywhere;
  color: var(--fg, #fafafa);
}

.join-qr-placeholder {
  flex: 1;
  min-height: 0;
  max-width: 100%;
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  padding: 16px;
  box-sizing: border-box;
  border: 1px dashed var(--border-strong, #3f3f46);
  border-radius: 12px;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 14px;
  color: var(--subtle, #71717a);
  text-align: center;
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
