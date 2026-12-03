import { latestValue, matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import type { ParticipantView } from "#domain/ParticipantView"
import { LiveParticipant } from "#queries/LiveParticipant"
import { LiveResults } from "#queries/LiveResults"
import {
  MAX_ENTRY_LENGTH,
  type ParticipantPoll,
  ParticipantSnapshot,
  PollId,
  PollOptionId,
  ResponseInput,
  type ResultsSnapshot
} from "@workshop/domain"
import { Effect, Layer, Option, Schema } from "effect"
import { Command, Component, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { errorMessage, makeApiClient, TEXT_LENGTH } from "../../api/ApiClient.ts"
import { ParticipantWrites } from "../../participants/services/ParticipantWrites.ts"
import { expectedResponse } from "../../results/services/ResultsOverlay.ts"
import { ResultsWrites } from "../../results/services/ResultsWrites.ts"
import { AppRoute } from "../../routes.ts"
import { annotated, Attr, withOutcome } from "../../telemetry/Spans.ts"

const JoinRoute = AppRoute.subset(["Join"])

const Props = Schema.Struct({ route: JoinRoute })

/**
 * Joining with the Join Code from the URL (`/join?code=<Join Code>`), which
 * sets the Participant cookie. Without a code the existing cookie decides.
 */
const JoinAttempt = UiSchema.TaggedEnum({
  /** The code is being sent. */
  Joining: {},
  /** No code, or the code was taken: the cookie decides. */
  Settled: {},
  /** The code was wrong, or the request failed. */
  Refused: {}
})
type JoinAttempt = typeof JoinAttempt.Type

const Model = Schema.Struct({
  join: JoinAttempt,
  /** The Word Cloud entry being typed, and the Poll it's for. Null shows the saved entry. */
  entryDraft: Schema.NullOr(Schema.Struct({ pollId: PollId, text: Schema.String })),
  /** The Poll whose answer form the Participant reopened to change their Response. */
  editing: Schema.NullOr(PollId),
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  SucceededJoinWithCode: {},
  FailedJoinWithCode: {},
  ChoseOption: { pollId: PollId, optionId: PollOptionId },
  ChangedEntry: { pollId: PollId, text: Schema.String },
  SubmittedEntry: { pollId: PollId, text: Schema.String },
  ClickedChangeAnswer: { pollId: PollId },
  SucceededRespond: { pollId: PollId },
  FailedRespond: { pollId: PollId, error: Schema.String }
})

/**
 * Joins with `joinCode`, setting the Participant cookie. The `web.join` span
 * records why joining failed as `workshop.outcome`, never the code.
 */
class JoinWithCode extends Command.Service<JoinWithCode>()("join/JoinWithCode", {
  args: { joinCode: Schema.String },
  success: Message
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient

      return ({ joinCode }) =>
        client.participant.join({ payload: { joinCode } }).pipe(
          withOutcome,
          Effect.match({
            onSuccess: () => Message.SucceededJoinWithCode(),
            onFailure: () => Message.FailedJoinWithCode()
          }),
          Effect.withSpan("web.join")
        )
    })
  )
}

/**
 * Sets the Participant's Response to the Active Poll, fails with the error's
 * message. The new Response shows at once: an optimistic patch of
 * {@link LiveParticipant}, dropped if the server refuses it. Runs queue, so
 * quick changes of mind reach the server in the order they were made, and
 * the last one shows. Nothing is invalidated: the live stream brings the
 * server's snapshot, and `ParticipantWrites` covers it until then. The
 * Poll's results count the new Response at once too: `ResultsWrites` lays it
 * over {@link LiveResults} until the server's results count it.
 */
class Respond extends Command.Service<Respond>()("join/Respond", {
  args: { pollId: PollId, response: ResponseInput },
  success: ParticipantSnapshot,
  error: Schema.String,
  mode: "queue",
  optimistic: ({ pollId, response }) => [
    LiveParticipant.patch({}, (view) =>
      view._tag === "Joined" && view.snapshot.activePoll?.id === pollId
        ? {
          ...view,
          snapshot: {
            ...view.snapshot,
            response: expectedResponse(pollId, response)
          }
        }
        : view)
  ]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeApiClient
      const writes = yield* ParticipantWrites
      const results = yield* ResultsWrites

      return ({ pollId, response }) =>
        client.participant.respond({ params: { pollId }, payload: response }).pipe(
          results.track(pollId, writes.serverResponse(), expectedResponse(pollId, response)),
          withOutcome,
          Effect.tap((snapshot) => Effect.sync(() => writes.record(snapshot))),
          Effect.mapError(errorMessage),
          annotated(
            "text" in response
              ? { [Attr.pollId]: pollId, [Attr.pollKind]: "wordCloud", [TEXT_LENGTH]: response.text.length }
              : { [Attr.pollId]: pollId, [Attr.pollKind]: "multipleChoice" }
          )
        )
    })
  )
}

/** Runs {@link Respond}, reporting back for `pollId`. */
const respond = ({ pollId, response }: { readonly pollId: PollId; readonly response: ResponseInput }) =>
  Respond.make({ pollId, response }).pipe(
    Command.match({
      onSuccess: () => Message.SucceededRespond({ pollId }),
      onFailure: (error) => Message.FailedRespond({ pollId, error })
    })
  )

/** The Participant's view of their state, or null before it loads. */
const joinedSnapshot = (view: ParticipantView | null): ParticipantSnapshot | null =>
  view?._tag === "Joined" ? view.snapshot : null

/** True when the Participant has answered the Active Poll and isn't changing their answer: the page shows results. */
const showsResults = (snapshot: ParticipantSnapshot | null, model: Model): snapshot is ParticipantSnapshot =>
  snapshot !== null &&
  snapshot.activePoll !== null &&
  snapshot.response?.pollId === snapshot.activePoll.id &&
  model.editing !== snapshot.activePoll.id

const INVALID_LINK = "This link isn't valid. Scan the QR code on the screen again."
const SIGNED_OUT = "The Join Code has changed. Scan the QR code on the screen again."

/**
 * The Participant View: the Active Poll's answer form, a waiting screen, or
 * the invalid-link message. Once the Participant answers, it shows the
 * Poll's live results (only the total while a Facilitator hides them), with
 * a button to go back and change the answer.
 *
 * An answer shows at once: `Respond` patches {@link LiveParticipant}
 * optimistically, and a refused answer drops back to the server's, with
 * the error, on the answer form. Follows the Active Poll live. When a
 * Facilitator changes the Join Code the stream ends, and the page asks the
 * Participant to scan the new QR code.
 */
export const ParticipantPage = Html.component({
  name: "ParticipantPage",
  props: Props,
  model: Model,
  message: Message,
  queries: {
    // Waits for a join with the URL's code, so the cookie it sets is the one read.
    participant: {
      query: LiveParticipant,
      args: ({ model }) => (JoinAttempt.is("Settled")(model.join) ? {} : undefined)
    },
    results: {
      query: LiveResults,
      // Open while a Poll is active, not only once answered, so the results
      // are ready (and follow the answer optimistically) when the page shows them.
      args: ({ queries }) => {
        const poll = joinedSnapshot(latestValue(queries.participant))?.activePoll
        return poll ? { pollId: poll.id } : undefined
      }
    }
  }
})
  .make({
    init: ($) => {
      const model = (join: JoinAttempt): Model => ({ join, editing: null, entryDraft: null, error: null })

      return Option.match(Option.fromUndefinedOr($.props.route.search.code), {
        onNone: () => model(JoinAttempt.Settled()),
        onSome: (joinCode) => $.set(model(JoinAttempt.Joining())).run(JoinWithCode.make({ joinCode }))
      })
    },
    update: {
      // Drops the code from the address bar, so reloading later reuses the cookie.
      SucceededJoinWithCode: ($) =>
        $.evolve({ join: JoinAttempt.Settled() }).run(
          Router.patchSearch(AppRoute, $.props.route, { code: undefined }).pipe(Command.asNoop)
        ),

      FailedJoinWithCode: ($) => $.evolve({ join: JoinAttempt.Refused() }),

      ChoseOption: ($, { optionId, pollId }) =>
        $.evolve({ editing: null, error: null }).run(respond({ pollId, response: { optionId } })),

      ChangedEntry: ($, { pollId, text }) => $.evolve({ entryDraft: { pollId, text }, error: null }),

      SubmittedEntry: ($, { pollId, text }) =>
        $.evolve({ editing: null, error: null }).run(respond({ pollId, response: { text } })),

      ClickedChangeAnswer: ($, { pollId }) => $.evolve({ editing: pollId, error: null }),

      SucceededRespond: ($, { pollId }) =>
        $.model.entryDraft?.pollId === pollId ? $.evolve({ entryDraft: null }) : $.model,

      // Back to the form, where the answer the server kept shows.
      FailedRespond: ($, { error, pollId }) => $.evolve({ editing: pollId, error })
    },
    view: (h, model) => {
      const invalidLink = (notice: string) =>
        h.div.class("card").children(h.h2("Can't join"), h.p.class("notice").children(notice))

      const waiting = () =>
        h.div
          .class("card waiting")
          .children(h.h2("You're in"), h.p.class("notice").children("Waiting for the next Poll. Keep this page open."))

      const optionsForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const chosen = snapshot.response?.pollId === poll.id ? snapshot.response.optionId : null
        const chosenLabel = poll.options.find((option) => option.id === chosen)?.label ?? null
        return h.div.class("card").children(
          h.h2(poll.question),
          h.div.class("answer-options").children(
            ...poll.options.map((option) =>
              h.button
                .class(option.id === chosen ? "answer-option chosen" : "answer-option")
                .attr("type", "button")
                .attr("aria-pressed", option.id === chosen ? "true" : "false")
                .on("click", () => Message.ChoseOption({ pollId: poll.id, optionId: option.id }))
                .children(option.label)
            )
          ),
          chosenLabel === null
            ? h.p.class("notice").children("Tap an option to answer.")
            : h.p.class("notice").children(`Your answer: ${chosenLabel}. Tap another option to change it.`)
        )
      }

      const entryForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const saved = snapshot.response?.pollId === poll.id ? snapshot.response.text : null
        const text = model.entryDraft?.pollId === poll.id ? model.entryDraft.text : (saved ?? "")
        return h.div.class("card").children(
          h.h2(poll.question),
          h.form
            .class("entry-form")
            .on("submit", () => Message.SubmittedEntry({ pollId: poll.id, text }))
            .children(
              h.label.class("visually-hidden").attr("for", "entry").children("Your answer"),
              h.input
                .attr("id", "entry")
                .attr("type", "text")
                .attr("maxlength", String(MAX_ENTRY_LENGTH))
                .attr("autocomplete", "off")
                .attr("placeholder", "Type a short answer")
                .value(text)
                .on("input", ({ value }) => Message.ChangedEntry({ pollId: poll.id, text: value })),
              h.button
                .class("button")
                .attr("type", "submit")
                .children(saved === null ? "Send" : "Update")
            ),
          saved === null
            ? h.p.class("notice").children(`Up to ${MAX_ENTRY_LENGTH} characters.`)
            : h.p.class("notice").children(`Your answer: ${saved}.`)
        )
      }

      const responseForm = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) =>
        poll.kind === "wordCloud" ? entryForm(poll, snapshot) : optionsForm(poll, snapshot)

      const answerLabel = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) =>
        poll.kind === "wordCloud"
          ? snapshot.response?.text
          : poll.options.find((option) => option.id === snapshot.response?.optionId)?.label

      const resultsCard = (poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
        const renderResults = (results: ResultsSnapshot | null) =>
          results === null
            ? h.p.class("notice").children("This Poll's results aren't available.")
            : results.hidden
            ? h.div.children(
              ResultsView(h, results),
              h.p.class("notice").children("Results show here once the Facilitator reveals them.")
            )
            : ResultsView(h, results)
        const resultsRefreshFailed = refreshFailure(h.queries.results)
        return h.div.class("card").children(
          h.h2(poll.question),
          h.p.class("notice").children(`Your answer: ${answerLabel(poll, snapshot) ?? ""}`),
          matchLoadable(h.queries.results, {
            onLoading: () => h.p.class("notice").children("Loading results..."),
            onFailure: (message) => h.p.class("notice").attr("role", "alert").children(message),
            onValue: renderResults
          }),
          resultsRefreshFailed !== null
            ? h.p.class("notice").attr("role", "status").children(staleText(resultsRefreshFailed))
            : null,
          h.div.class("actions").children(
            h.button
              .class("button secondary")
              .attr("type", "button")
              .on("click", () => Message.ClickedChangeAnswer({ pollId: poll.id }))
              .children("Change answer")
          )
        )
      }

      const view = latestValue(h.queries.participant)
      const snapshot = joinedSnapshot(view)
      // Once this device isn't a Participant, a Response's error is moot.
      const refused = JoinAttempt.is("Refused")(model.join)
      const joined = !refused && snapshot !== null

      const refreshFailed = refreshFailure(h.queries.participant)
      const body = refused
        ? invalidLink(INVALID_LINK)
        : matchLoadable(h.queries.participant, {
          onLoading: () => h.div.class("card").children("Loading..."),
          onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
          onValue: (value) => {
            switch (value._tag) {
              case "SignedOut":
                return invalidLink(SIGNED_OUT)
              case "NotJoined":
                return invalidLink(INVALID_LINK)
              case "Joined": {
                const poll = value.snapshot.activePoll
                if (poll === null) return waiting()
                return showsResults(value.snapshot, model)
                  ? resultsCard(poll, value.snapshot)
                  : responseForm(poll, value.snapshot)
              }
            }
          }
        })

      return h.div
        .class("container")
        .children(
          h.header.class("header").children(h.h1("Effect Days Workshop")),
          model.error !== null && joined ? h.div.class("error").children(model.error) : null,
          refreshFailed !== null && joined
            ? h.div.class("error").attr("role", "status").children(staleText(refreshFailed))
            : null,
          body
        )
    }
  })
  .pipe(
    Component.provide(
      // One `ParticipantWrites` and one `ResultsWrites` behind the queries and `Respond`.
      Layer.mergeAll(LiveParticipant.layer, LiveResults.layer, Respond.layer, JoinWithCode.layer).pipe(
        Layer.provide([ParticipantWrites.layer, ResultsWrites.layer])
      )
    )
  )
