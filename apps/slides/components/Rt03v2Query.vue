<script setup lang="ts">
// Lecture 5 slide 3, option 2: the journal as a query against the object's SQLite file.
// step 0: the sqlite3 command and the column header, no rows yet
// step 1: the run row (the payload) and ActivatePoll
// step 2: the TimeLimit clock row, with its deliver_at
// step 3: the clock fired (deferred), then ClosePoll and SnapshotResults
// step 4: DeliverResults attempt 1, the retry sleep, DeliverResults attempt 2
// Rows are the real ones from the spike, shown as Poll 42 / execution id d91da054….
// The deliver_at value is illustrative. The file path is shortened.
import { useSlideContext } from "@slidev/client"

defineProps<{ step: number }>()
const { $renderContext, $nav } = useSlideContext()
const live = ["slide", "presenter"].includes($renderContext.value) &&
  !$nav.value.isPrintMode &&
  !new URLSearchParams(location.search).has("print")

interface Row {
  tag: string
  entity: string
  deliverAt: string | null
  payload: string
  group: number
  clock?: boolean
}

const rows: Array<Row> = [
  {
    tag: "run",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"pollId":42,"duration":{"_tag":"Millis","value":10000}}`,
    group: 1
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"ActivatePoll","attempt":1,"withTransaction":false}`,
    group: 1
  },
  {
    tag: "run",
    entity: "Workflow/-/DurableClock",
    deliverAt: "1796584069363",
    payload:
      `{"name":"TimeLimit","workflowName":"TimedPoll","wakeUp":1796584069363}`,
    group: 2,
    clock: true
  },
  {
    tag: "deferred",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload:
      `{"name":"DurableClock/TimeLimit","exit":{"_tag":"Success","value":null}}`,
    group: 3
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"ClosePoll","attempt":1,…}`,
    group: 3
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"SnapshotResults",…}`,
    group: 3
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"DeliverResults","attempt":1,…}`,
    group: 4
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"Activity.retry/DeliverResults/1",…}`,
    group: 4
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"DurableClock/Activity.retry/DeliverResults/1",…}`,
    group: 4
  },
  {
    tag: "activity",
    entity: "Workflow/TimedPoll",
    deliverAt: null,
    payload: `{"name":"DeliverResults","attempt":2,…}`,
    group: 4
  }
]
</script>

<template>
  <div class="q" :class="{ still: !live }">
    <div class="q-bar mono">
      <span class="q-dots"><i></i><i></i><i></i></span>
      <span class="q-title">apps/workshop</span>
      <span class="q-file">one SQLite file per Durable Object</span>
    </div>

    <div class="q-body mono">
      <div class="q-line q-cmd">
        <span class="q-dollar">$</span> sqlite3
        .alchemy/local/workshop-worker-dev-…-WorkshopObject/….sqlite
      </div>
      <div class="q-line q-cmd">
        <span class="q-prompt">sqlite&gt;</span>
        <span class="kw">select</span> tag, entity_type, deliver_at, payload
        <span class="kw">from</span> <span class="tbl">cluster_messages</span>
      </div>
      <div class="q-line q-cmd">
        <span class="q-prompt q-cont">...&gt;</span>
        <span class="kw">where</span> entity_id =
        <span class="str">'d91da054…'</span>;
        <span class="q-dim">-- Poll 42's execution id</span>
      </div>

      <div class="q-grid">
        <div class="q-row q-head">
          <span>tag</span>
          <span>entity_type</span>
          <span>deliver_at</span>
          <span>payload</span>
        </div>
        <div
          v-for="(r, i) in rows"
          :key="i"
          class="q-row"
          :class="{
            shown: step >= r.group,
            now: step === r.group,
            clock: r.clock
          }"
        >
          <span class="c-tag" :class="'t-' + r.tag">{{ r.tag }}</span>
          <span class="c-entity">{{ r.entity }}</span>
          <span class="c-at" :class="{ null: r.deliverAt === null }">{{
            r.deliverAt ?? "null"
          }}</span>
          <span class="c-payload">{{ r.payload }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.q {
  margin-top: 20px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: color-mix(in srgb, var(--card) 70%, transparent);
  overflow: hidden;
}
.q-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 34px;
  padding: 0 18px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  font-size: 13px;
  color: var(--subtle);
}
.q-dots {
  display: inline-flex;
  gap: 6px;
}
.q-dots i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--border-strong);
}
.q-title {
  color: var(--muted);
}
.q-file {
  margin-left: auto;
  padding: 1px 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  color: var(--fg-2);
}
.q-body {
  padding: 12px 22px 14px;
  font-size: 14px;
  line-height: 23px;
  color: var(--fg-2);
}
.q-line {
  white-space: nowrap;
}
.q-cmd {
  color: var(--fg);
}
.q-dollar {
  color: var(--subtle);
}
.q-prompt {
  display: inline-block;
  min-width: 64px;
  color: var(--subtle);
}
.q-cont {
  text-align: right;
  padding-right: 6px;
}
.kw {
  color: var(--brand-soft);
}
.tbl {
  color: var(--brand);
}
.str {
  color: var(--fg-2);
}
.q-dim {
  color: var(--subtle);
}

.q-grid {
  margin-top: 12px;
}
.q-row {
  display: grid;
  grid-template-columns: 76px 196px 120px minmax(0, 1fr);
  column-gap: 14px;
  align-items: center;
  height: 27px;
  padding: 0 8px;
  border-radius: 5px;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.35s ease, transform 0.35s ease, background 0.35s ease;
}
.q-row > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.q-head {
  opacity: 1;
  transform: none;
  height: 26px;
  border-bottom: 1px dashed var(--border-strong);
  border-radius: 0;
  margin-bottom: 4px;
  color: var(--subtle);
}
.q-row.shown {
  opacity: 1;
  transform: none;
}
/* A run of highlighted rows reads as one block: square corners inside it,
   rounded only at its first and last row. */
.q-row.now {
  border-radius: 0;
  background: color-mix(in srgb, var(--brand) 9%, transparent);
}
.q-row:not(.now) + .q-row.now {
  border-top-left-radius: 5px;
  border-top-right-radius: 5px;
}
.q-row.now:last-child,
.q-row.now:has(+ .q-row:not(.now)) {
  border-bottom-left-radius: 5px;
  border-bottom-right-radius: 5px;
}
.c-tag {
  color: var(--fg);
}
.t-run {
  color: var(--brand);
}
.t-deferred {
  color: var(--brand-soft);
}
.c-entity {
  color: var(--muted);
}
.c-at {
  color: var(--fg);
}
.c-at.null {
  color: var(--subtle);
}
.q-row.clock .c-at {
  justify-self: start;
  padding: 0 6px;
  border: 1px solid var(--brand);
  border-radius: 5px;
  color: var(--brand);
  font-weight: 600;
  line-height: 20px;
}
.q-row.clock .c-entity {
  color: var(--fg-2);
}
.c-payload {
  color: var(--fg-2);
}

.q.still * {
  transition: none !important;
}
</style>
