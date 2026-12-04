<script setup lang="ts">
import {
  onSlideEnter,
  onSlideLeave,
  useIsSlideActive,
  useNav,
  useSlideContext
} from "@slidev/client"
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch
} from "vue"
import { pollAtPosition } from "./deckPolls"
import {
  cloudWords,
  type DeckResults,
  decodeResultsMessage,
  isNewer,
  responsesLabel,
  resultRows,
  streamGone
} from "./deckResults"
import { shouldActivatePoll } from "./livePollActivation"
import {
  activatePoll,
  appOrigin,
  closePoll,
  loadError,
  loadPresentations,
  pollStreamUrl,
  presentationId,
  presentations,
  presenterToken,
  setPollStatus
} from "./workshopDeck"

const props = defineProps<{
  /** 1-based, in the Presentation's Dashboard order. */
  poll: number | string
}>()

const MAX_ATTEMPTS = 3
const RETRY_MS = 1500
const RECONNECT_MS = 3000
// A hidden page's stream may have died silently.
const RESYNC_AFTER_HIDDEN_MS = 10_000

const { $renderContext } = useSlideContext()
const { isPrintMode } = useNav()
const isSlideActive = useIsSlideActive()
const live = computed(() =>
  shouldActivatePoll({
    renderContext: $renderContext.value,
    printMode: isPrintMode.value
  })
)

const lookup = computed(() =>
  presentations.value === null || presentationId.value === null
    ? null
    : pollAtPosition(
      presentations.value,
      presentationId.value,
      Number(props.poll)
    )
)
const pollId = computed(
  () => (lookup.value?._tag === "Found" ? lookup.value.pollId : null)
)
const notice = computed(() => {
  if (appOrigin === null) return "Set workshopApp in the deck's headmatter."
  if (presenterToken.value === null) {
    return "No Presenter Token yet. Enter it on the setup slide."
  }
  if (loadError.value !== null) return loadError.value
  if (presentationId.value === null) {
    return "No Presentation chosen yet. Pick one on the setup slide."
  }
  if (lookup.value?._tag === "NoPresentation") {
    return "The chosen Presentation is gone. Pick another on the setup slide."
  }
  if (lookup.value?._tag === "NoPoll") {
    return `Poll ${props.poll} not found: the Presentation has ${lookup.value.pollCount}.`
  }
  return null
})

const results = shallowRef<DeckResults | null>(null)
const activationError = ref<string | null>(null)
const streamError = ref<string | null>(null)

const rows = computed(
  () => (results.value === null ? [] : resultRows(results.value))
)
const words = computed(
  () => (results.value === null ? [] : cloudWords(results.value))
)

let wantActivation = false
let attempts = 0
let retry: ReturnType<typeof setTimeout> | undefined
// Null when this view opened no Poll, so a Poll opened elsewhere stays open.
let openedPollId: number | null = null
// A close waits for the last activation so it can't land first.
let activation: Promise<unknown> = Promise.resolve()

onSlideEnter(async () => {
  if (!live.value) return
  // Pick up any reordering on the Dashboard before activating.
  await loadPresentations()
  if (!isSlideActive.value) return
  wantActivation = true
  attempts = 0
  void activate()
})

onSlideLeave(() => {
  wantActivation = false
  clearTimeout(retry)
  const id = openedPollId
  openedPollId = null
  if (id === null) return
  // The slide is gone, so a failed close has nowhere to show; close it from
  // the Dashboard instead.
  void activation.then(() => closePoll(id))
})

// The Poll may be found only after the slide was entered: once the Presentations load, or when it moved.
watch(pollId, () => {
  activationError.value = null
  if (wantActivation) {
    attempts = 0
    void activate()
  }
})

async function activate() {
  clearTimeout(retry)
  const id = pollId.value
  if (!wantActivation || id === null || attempts >= MAX_ATTEMPTS) return
  attempts++
  openedPollId = id
  const request = activatePoll(id)
  activation = request
  const error = await request
  if (!wantActivation || pollId.value !== id) return
  activationError.value = error
  if (error === null) wantActivation = false
  else retry = setTimeout(activate, RETRY_MS)
}

const streamUrl = computed(() =>
  appOrigin !== null && pollId.value !== null &&
    (isSlideActive.value || isPrintMode.value)
    ? pollStreamUrl(appOrigin, pollId.value)
    : null
)

let source: EventSource | null = null
let reconnect: ReturnType<typeof setTimeout> | undefined
let hiddenAt: number | null = null

function open(url: string) {
  close()
  const stream = new EventSource(url)
  stream.onmessage = (event) => {
    const next = decodeResultsMessage(event.data)
    if (
      next === null || next.pollId !== pollId.value ||
      !isNewer(next, results.value)
    ) return
    results.value = next
    streamError.value = null
  }
  stream.onerror = () => {
    // While CONNECTING the browser retries on its own. CLOSED means it gave up
    // (an error status, or not an event stream), so try again later.
    if (stream.readyState !== EventSource.CLOSED) return
    void reconnectUnlessGone(stream, url)
  }
  source = stream
}

async function reconnectUnlessGone(stream: EventSource, url: string) {
  const gone = await streamGone(url)
  if (source !== stream) return
  if (!gone) {
    streamError.value = "Live results are unavailable. Retrying…"
    reconnect = setTimeout(() => open(url), RECONNECT_MS)
    return
  }
  // Deleted: stop here, and look the position up again, which may now be
  // another Poll or none.
  close()
  results.value = null
  const id = pollId.value
  await loadPresentations()
  if (pollId.value === id) streamError.value = "This Poll was deleted."
}

function close() {
  clearTimeout(reconnect)
  source?.close()
  source = null
}

watch(
  streamUrl,
  (url) => {
    streamError.value = null
    if (url === null) close()
    else open(url)
  },
  { immediate: true }
)

watch(pollId, () => {
  results.value = null
})

watch(results, (next) => {
  if (next !== null) setPollStatus(next.pollId, next.status)
})

function onVisibilityChange() {
  if (document.visibilityState === "hidden") {
    hiddenAt = Date.now()
    return
  }
  const wasHidden = hiddenAt !== null &&
    Date.now() - hiddenAt >= RESYNC_AFTER_HIDDEN_MS
  hiddenAt = null
  if (wasHidden && streamUrl.value !== null) open(streamUrl.value)
}

onMounted(() => {
  document.addEventListener("visibilitychange", onVisibilityChange)
  if (presentations.value === null) void loadPresentations()
})

onBeforeUnmount(() => {
  clearTimeout(retry)
  close()
  document.removeEventListener("visibilitychange", onVisibilityChange)
})
</script>

<template>
  <div class="live-poll">
    <template v-if="results !== null">
      <h2 class="live-poll-question">{{ results.question }}</h2>
      <div v-if="results.hidden" class="live-poll-hidden">
        <p class="live-poll-hidden-label">Results hidden</p>
        <p class="live-poll-total">{{ responsesLabel(results.total) }}</p>
      </div>
      <div v-else-if="results.kind === 'wordCloud'" class="live-poll-cloud">
        <p v-if="words.length === 0" class="live-poll-empty">No entries yet</p>
        <ul v-else>
          <li
            v-for="word in words"
            :key="word.text"
            :style="{ fontSize: `${word.size}em` }"
            :title="`${word.text}: ${word.count}`"
          >
            {{ word.text }}
          </li>
        </ul>
        <p v-if="words.length > 0" class="live-poll-total">
          {{ responsesLabel(results.total) }}
        </p>
      </div>
      <div v-else class="live-poll-rows">
        <ol>
          <li
            v-for="row in rows"
            :key="row.key"
            :class="{ leading: row.leading }"
          >
            <div class="fill" :style="{ width: `${row.share}%` }" />
            <span class="key">{{ row.key }}</span>
            <span class="label">{{ row.label }}</span>
            <span class="percent">{{ row.share }}%</span>
            <span class="count">{{ row.count }}</span>
          </li>
        </ol>
        <p class="live-poll-total">{{ responsesLabel(results.total) }}</p>
      </div>
    </template>
    <p
      v-if="live && (notice ?? activationError ?? streamError) !== null"
      class="live-poll-notice"
    >
      {{ notice ?? activationError ?? streamError }}
    </p>
  </div>
</template>

<style scoped>
.live-poll {
  --lp-fg: var(--fg, #fafafa);
  --lp-fg-2: var(--fg-2, #d4d4d8);
  --lp-muted: var(--muted, #a1a1aa);
  --lp-subtle: var(--subtle, #71717a);
  --lp-border: var(--border, #27272a);
  --lp-brand: var(--brand, oklch(0.765 0.177 163.223));

  position: relative;
  width: 100%;
  height: 100%;
  min-height: 20rem;
  display: flex;
  flex-direction: column;
  color: var(--lp-fg);
}

.live-poll-question {
  margin: 0 0 16px;
  max-width: 1050px;
  font-size: 46px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.live-poll-rows,
.live-poll-cloud,
.live-poll-hidden {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.live-poll-rows ol {
  list-style: none;
  margin: 0;
  padding: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.live-poll-rows li {
  position: relative;
  flex: 0 1 74px;
  min-height: 40px;
  display: flex;
  align-items: center;
  gap: 0.75em;
  padding: 0 1.1em;
  border: 1px solid var(--lp-border);
  border-radius: 12px;
  overflow: hidden;
  background: rgb(24 24 27 / 0.6);
  font-size: 23px;
}

.live-poll-rows li > :not(.fill) {
  position: relative;
}

.live-poll-rows .fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: rgb(113 113 122 / 0.18);
  border-right: 2px solid #52525b;
  transition: width 0.4s ease;
}

.live-poll-rows .key,
.live-poll-rows .count {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 0.62em;
  color: var(--lp-subtle);
  font-variant-numeric: tabular-nums;
}

.live-poll-rows .key {
  width: 1.4em;
}

.live-poll-rows .count {
  width: 3.2em;
  text-align: right;
}

.live-poll-rows .label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.live-poll-rows .percent {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 1.3em;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.live-poll-rows li.leading {
  border-color: color-mix(in srgb, var(--lp-brand) 45%, var(--lp-border));
}

.live-poll-rows li.leading .fill {
  background: color-mix(in srgb, var(--lp-brand) 20%, transparent);
  border-right-color: var(--lp-brand);
}

.live-poll-rows li.leading .key {
  color: var(--lp-brand);
}

.live-poll-total {
  margin: 18px 0 0;
  text-align: right;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 15px;
  font-weight: 500;
  color: var(--lp-fg-2);
}

.live-poll-cloud ul {
  list-style: none;
  margin: 0;
  padding: 16px 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0.25em 0.75em;
  font-size: 26px;
  line-height: 1.1;
}

.live-poll-cloud li {
  font-weight: 700;
  color: var(--lp-fg);
}

.live-poll-cloud li:nth-child(3n+2) {
  color: var(--lp-fg-2);
}

.live-poll-cloud li:nth-child(3n) {
  color: var(--lp-muted);
}

.live-poll-empty {
  margin: 0;
  text-align: center;
  color: var(--lp-muted);
}

.live-poll-hidden {
  align-items: center;
  text-align: center;
}

.live-poll-hidden-label {
  margin: 0 0 8px;
  font-size: 40px;
  font-weight: 600;
}

.live-poll-hidden .live-poll-total {
  margin: 0;
  text-align: center;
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
