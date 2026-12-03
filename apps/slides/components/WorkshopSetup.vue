<!--
  <WorkshopSetup />

  The deck's setup slide: enter the Embed Key and pick the Presentation once,
  before the talk. Every `<LivePoll>` and `<JoinQr>` in the deck then uses
  them. Both are kept in this browser's localStorage, never in the deck
  source. The form shows only in the play and presenter views, so it never
  appears in an exported PDF. See README.md.
-->
<script setup lang="ts">
import { useNav, useSlideContext } from "@slidev/client"
import { computed, onMounted, ref } from "vue"
import { shouldActivatePoll } from "./livePollActivation"
import {
  appOrigin,
  choosePresentation,
  embedKey,
  forgetKey,
  loadError,
  loadPresentations,
  presentationId,
  presentations,
  saveKey
} from "./workshopDeck"

const { $renderContext } = useSlideContext()
const { isPrintMode } = useNav()
const live = computed(() =>
  shouldActivatePoll({
    renderContext: $renderContext.value,
    printMode: isPrintMode.value
  })
)

const draft = ref("")
const chosen = computed(() =>
  presentations.value?.find((p) => p.id === presentationId.value) ?? null
)

function submitKey() {
  const key = draft.value.trim()
  if (key === "") return
  saveKey(key)
  draft.value = ""
}

onMounted(() => {
  if (presentations.value === null) void loadPresentations()
})
</script>

<template>
  <div class="workshop-setup">
    <p v-if="appOrigin === null" class="setup-error">
      Add <code>workshopApp: https://…</code> to the deck's headmatter.
    </p>
    <template v-else-if="live">
      <section>
        <h3>Embed Key</h3>
        <form
          v-if="embedKey === null"
          class="setup-row"
          @submit.prevent="submitKey"
        >
          <input
            v-model="draft"
            type="password"
            autocomplete="off"
            placeholder="ek_…"
            aria-label="Embed Key"
          />
          <button type="submit">Save</button>
        </form>
        <div v-else class="setup-row">
          <span>Saved for {{ appOrigin }}</span>
          <button type="button" @click="forgetKey">Change</button>
        </div>
        <p v-if="loadError !== null" class="setup-error">{{ loadError }}</p>
      </section>

      <section v-if="embedKey !== null && presentations !== null">
        <h3>Presentation</h3>
        <p v-if="presentations.length === 0">
          No Presentations yet. Create one on the Dashboard.
        </p>
        <div class="setup-choices">
          <button
            v-for="presentation in presentations"
            :key="presentation.id"
            type="button"
            :class="{ chosen: presentation.id === presentationId }"
            @click="choosePresentation(presentation.id)"
          >
            {{ presentation.title }} <span>{{ presentation.polls.length }}
              Polls</span>
          </button>
        </div>
        <button type="button" class="setup-refresh" @click="loadPresentations">
          Refresh
        </button>
      </section>

      <section v-if="chosen !== null">
        <h3>Polls</h3>
        <ol class="setup-polls">
          <li v-for="(poll, index) in chosen.polls" :key="poll.id">
            <code>&lt;LivePoll :poll="{{ index + 1 }}" /&gt;</code> {{
              poll.question
            }}
          </li>
        </ol>
      </section>
    </template>
  </div>
</template>

<style scoped>
.workshop-setup {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  font-size: 0.875rem;
}

.workshop-setup h3 {
  margin: 0 0 0.5rem;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.7;
}

.workshop-setup p {
  margin: 0.5rem 0 0;
}

.setup-row,
.setup-choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.workshop-setup input {
  width: 18rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid rgb(255 255 255 / 0.35);
  border-radius: 0.25rem;
  background: transparent;
  color: inherit;
}

.workshop-setup button {
  padding: 0.25rem 0.625rem;
  border: 1px solid rgb(255 255 255 / 0.35);
  border-radius: 0.25rem;
  color: inherit;
}

.setup-choices button.chosen {
  border-color: currentColor;
  background: rgb(255 255 255 / 0.12);
}

.setup-choices button span {
  margin-left: 0.375rem;
  opacity: 0.6;
}

.setup-refresh {
  margin-top: 0.5rem;
  font-size: 0.75rem;
}

.setup-polls {
  margin: 0;
  padding-left: 0;
  list-style: none;
}

.setup-polls li {
  margin: 0.25rem 0;
}

.setup-polls code {
  margin-right: 0.5rem;
  opacity: 0.7;
}

.setup-error {
  color: rgb(248 113 113);
}
</style>
