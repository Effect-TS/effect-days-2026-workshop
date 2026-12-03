import { CardButton } from "#components/CardButton"
import { CardTextField } from "#components/CardTextField"
import { ChoiceToggle } from "#components/ChoiceToggle"
import { matchLoadable, refreshFailure, staleText } from "#components/Loadable"
import { ResultsView } from "#components/ResultsView"
import { ActionFailure, actionFailureText } from "#domain/Action"
import { ParticipantView } from "#domain/ParticipantView"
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
import { Array, Effect, Layer, Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Router, UiSchema, UiStruct } from "effect/ui"
import { Html } from "effect/ui/html"
import { Form } from "effect/ui/kit"
import {
  ApiClient,
  failingWithActionFailure
} from "../../api/services/ApiClient.ts"
import { LiveStream } from "../../live/services/LiveStream.ts"
import { ParticipantWrites } from "../../participants/services/ParticipantWrites.ts"
import { expectedResponse } from "../../results/services/ResultsOverlay.ts"
import { ResultsWrites } from "../../results/services/ResultsWrites.ts"
import { AppRoute } from "../../routes.ts"
import { annotated, Attr, withOutcome } from "../../telemetry/Spans.ts"

const JoinRoute = AppRoute.subset(["Join"])

export const ParticipantPageProps = Schema.Struct({ route: JoinRoute })

/**
 * Joining with the Join Code from the URL (`/join?code=<Join Code>`), which
 * sets the Participant cookie. Without a code the existing cookie decides.
 */
export const JoinAttempt = UiSchema.TaggedEnum({
  /** The code is being sent. */
  Joining: {},
  /** No code, or the code was taken: the cookie decides. */
  Settled: {},
  /** The code was wrong, or the request failed. */
  Refused: {}
})
export type JoinAttempt = typeof JoinAttempt.Type

export const ParticipantPageModel = Schema.Struct({
  join: JoinAttempt,
  /** The Word Cloud entry being typed, and the Poll it's for. None shows the saved entry. */
  maybeEntryDraft: Schema.Option(
    Schema.Struct({ pollId: PollId, text: Schema.String })
  ),
  /** The Poll whose answer form the Participant reopened to change their Response. */
  maybeEditing: Schema.Option(PollId),
  /** Why the last answer didn't count. */
  maybeFailure: Schema.Option(ActionFailure)
})
export type ParticipantPageModel = typeof ParticipantPageModel.Type

export const ParticipantPageMessage = UiSchema.TaggedEnum({
  SucceededJoinWithCode: {},
  FailedJoinWithCode: {},
  ToggledOption: { pollId: PollId, optionId: PollOptionId },
  UpdatedEntry: { pollId: PollId, text: Schema.String },
  SubmittedEntryForm: { pollId: PollId, text: Schema.String },
  ClickedChangeAnswer: { pollId: PollId },
  SucceededRespond: { pollId: PollId },
  FailedRespond: { pollId: PollId, failure: ActionFailure }
})
export type ParticipantPageMessage = typeof ParticipantPageMessage.Type

/**
 * Joins with `joinCode`, setting the Participant cookie. The `web.join` span
 * records why joining failed as `workshop.outcome`, never the code.
 */
export class JoinWithCode
  extends Command.Service<JoinWithCode>()("join/JoinWithCode", {
    args: { joinCode: Schema.String },
    success: ParticipantPageMessage
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ joinCode }) =>
        client.participant.join({ payload: { joinCode } }).pipe(
          withOutcome,
          Effect.match({
            onSuccess: () => ParticipantPageMessage.SucceededJoinWithCode(),
            onFailure: () => ParticipantPageMessage.FailedJoinWithCode()
          }),
          Effect.withSpan("web.join")
        )
    })
  )
}

/**
 * Sets the Participant's Response to the Active Poll, failing with why it
 * didn't count. The new Response shows at once: an optimistic patch of
 * {@link LiveParticipant}, dropped if the server refuses it. Runs queue, so
 * quick changes of mind reach the server in the order they were made, and
 * the last one shows. Nothing is invalidated: the live stream brings the
 * server's snapshot, and `ParticipantWrites` covers it until then. The
 * Poll's results count the new Response at once too: `ResultsWrites` lays it
 * over {@link LiveResults} until the server's results count it.
 */
export class Respond extends Command.Service<Respond>()("join/Respond", {
  args: { pollId: PollId, response: ResponseInput },
  success: ParticipantSnapshot,
  error: ActionFailure,
  mode: "queue",
  optimistic: ({ pollId, response }) => [
    LiveParticipant.patch(
      {},
      (view) =>
        ParticipantView.is("Joined")(view) &&
          view.snapshot.activePoll?.id === pollId
          ? ParticipantView.Joined({
            snapshot: UiStruct.evolve(view.snapshot, {
              response: expectedResponse(pollId, response)
            })
          })
          : view
    )
  ]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient
      const writes = yield* ParticipantWrites
      const results = yield* ResultsWrites

      return ({ pollId, response }) =>
        client.participant.respond({ params: { pollId }, payload: response })
          .pipe(
            results.track(pollId, {
              maybeFrom: writes.serverResponse(),
              to: expectedResponse(pollId, response)
            }),
            Effect.tap((snapshot) =>
              Effect.sync(() => writes.record(snapshot))
            ),
            failingWithActionFailure,
            annotated(
              "text" in response
                ? {
                  [Attr.pollId]: pollId,
                  [Attr.pollKind]: "wordCloud",
                  [Attr.entryLength]: response.text.length
                }
                : { [Attr.pollId]: pollId, [Attr.pollKind]: "multipleChoice" }
            )
          )
    })
  )
}

/** Runs {@link Respond}, reporting back for `pollId`. */
const respond = (
  { pollId, response }: {
    readonly pollId: PollId
    readonly response: ResponseInput
  }
) =>
  Respond.make({ pollId, response }).pipe(
    Command.match({
      onSuccess: () => ParticipantPageMessage.SucceededRespond({ pollId }),
      onFailure: (failure) =>
        ParticipantPageMessage.FailedRespond({ pollId, failure })
    })
  )

/** The Participant's snapshot while they're joined. */
const joinedSnapshot = (
  view: ParticipantView
): Option.Option<ParticipantSnapshot> =>
  ParticipantView.is("Joined")(view)
    ? Option.some(view.snapshot)
    : Option.none()

/** True when the Participant has answered the Active Poll and isn't changing their answer: the page shows results. */
const showsResults = (
  { poll, snapshot }: {
    readonly poll: ParticipantPoll
    readonly snapshot: ParticipantSnapshot
  },
  model: ParticipantPageModel
): boolean =>
  snapshot.response?.pollId === poll.id &&
  !Option.contains(model.maybeEditing, poll.id)

const INVALID_LINK =
  "This link isn't valid. Scan the QR code on the screen again."
const SIGNED_OUT =
  "The Join Code has changed. Scan the QR code on the screen again."

const ParticipantPageDef = Html.component({
  name: "ParticipantPage",
  props: ParticipantPageProps,
  model: ParticipantPageModel,
  message: ParticipantPageMessage,
  queries: {
    // Waits for a join with the URL's code, so the cookie it sets is the one read.
    participant: {
      query: LiveParticipant,
      args: (
        { model }
      ) => (JoinAttempt.is("Settled")(model.join) ? {} : undefined)
    },
    results: {
      query: LiveResults,
      // Open while a Poll is active, not only once answered, so the results
      // are ready (and follow the answer optimistically) when the page shows them.
      args: ({ queries }) =>
        AsyncResult.value(queries.participant).pipe(
          Option.flatMap(joinedSnapshot),
          Option.flatMapNullishOr((snapshot) => snapshot.activePoll),
          Option.map((poll) => ({ pollId: poll.id })),
          Option.getOrUndefined
        )
    }
  }
})

const invalidLink = ParticipantPageDef.fragment((h, notice: string) =>
  h.div.class("card").children(
    h.h2("Can't join"),
    h.p.class("notice").children(notice)
  )
)

const waiting = ParticipantPageDef.fragment((h) =>
  h.div
    .class("card waiting")
    .children(
      h.h2("You're in"),
      h.p.class("notice").children(
        "Waiting for the next Poll. Keep this page open."
      )
    )
)

const optionsForm = ParticipantPageDef.fragment((h, { poll, snapshot }: {
  readonly poll: ParticipantPoll
  readonly snapshot: ParticipantSnapshot
}) => {
  const maybeChosen = Option.fromNullishOr(snapshot.response).pipe(
    Option.filter((response) => response.pollId === poll.id),
    Option.flatMapNullishOr((response) => response.optionId)
  )
  const maybeChosenLabel = Option.flatMap(
    maybeChosen,
    (chosen) => Array.findFirst(poll.options, (option) => option.id === chosen)
  ).pipe(Option.map((option) => option.label))

  return h.div.class("card").children(
    h.h2(poll.question),
    h.div.class("answer-options").children(
      Array.map(poll.options, (option) =>
        ChoiceToggle(h, {
          pressed: Option.contains(maybeChosen, option.id),
          onPress: ParticipantPageMessage.ToggledOption({
            pollId: poll.id,
            optionId: option.id
          })
        }).children(option.label))
    ),
    Option.match(maybeChosenLabel, {
      onNone: () => h.p.class("notice").children("Tap an option to answer."),
      onSome: (label) =>
        h.p.class("notice").children(
          `Your answer: ${label}. Tap another option to change it.`
        )
    })
  )
})

const entryForm = ParticipantPageDef.fragment((h, { model, poll, snapshot }: {
  readonly poll: ParticipantPoll
  readonly snapshot: ParticipantSnapshot
  readonly model: ParticipantPageModel
}) => {
  const maybeSaved = Option.fromNullishOr(snapshot.response).pipe(
    Option.filter((response) => response.pollId === poll.id),
    Option.flatMapNullishOr((response) => response.text)
  )
  const text = Option.filter(
    model.maybeEntryDraft,
    (draft) => draft.pollId === poll.id
  ).pipe(
    Option.map((draft) => draft.text),
    Option.orElse(() => maybeSaved),
    Option.getOrElse(() => "")
  )

  return h.div.class("card").children(
    h.h2(poll.question),
    Form(h, {
      onEmit: () =>
        ParticipantPageMessage.SubmittedEntryForm({ pollId: poll.id, text }),
      view: (form) =>
        form.root(h.form.class("entry-form")).children(
          CardTextField(h, {
            key: "entry",
            label: "Your answer",
            value: text,
            onUpdate: (value) =>
              ParticipantPageMessage.UpdatedEntry({
                pollId: poll.id,
                text: value
              }),
            element: h.input
              .attr("maxlength", String(MAX_ENTRY_LENGTH))
              .attr("autocomplete", "off")
              .attr("placeholder", "Type a short answer")
          }),
          CardButton(h, { variant: "primary", type: "submit" }).children(
            Option.isNone(maybeSaved) ? "Send" : "Update"
          )
        )
    }),
    Option.match(maybeSaved, {
      onNone: () =>
        h.p.class("notice").children(`Up to ${MAX_ENTRY_LENGTH} characters.`),
      onSome: (saved) => h.p.class("notice").children(`Your answer: ${saved}.`)
    })
  )
})

const resultsCard = ParticipantPageDef.fragment((h, { poll, snapshot }: {
  readonly poll: ParticipantPoll
  readonly snapshot: ParticipantSnapshot
}) => {
  const answerLabel = poll.kind === "wordCloud"
    ? snapshot.response?.text
    : Array.findFirst(
      poll.options,
      (option) => option.id === snapshot.response?.optionId
    ).pipe(
      Option.map((option) => option.label),
      Option.getOrUndefined
    )

  const results = (results: ResultsSnapshot) =>
    results.hidden
      ? h.div.children(
        ResultsView(h, results),
        h.p.class("notice").children(
          "Results show here once the Facilitator reveals them."
        )
      )
      : ResultsView(h, results)

  return h.div.class("card").children(
    h.h2(poll.question),
    h.p.class("notice").children(`Your answer: ${answerLabel ?? ""}`),
    matchLoadable(h.queries.results, {
      onLoading: () => h.p.class("notice").children("Loading results..."),
      onFailure: (message) =>
        h.p.class("notice").attr("role", "alert").children(message),
      onValue: Option.match({
        onNone: () =>
          h.p.class("notice").children("This Poll's results aren't available."),
        onSome: results
      })
    }),
    Option.match(refreshFailure(h.queries.results), {
      onNone: () => null,
      onSome: (message) =>
        h.p.class("notice").attr("role", "status").children(staleText(message))
    }),
    h.div.class("actions").children(
      CardButton(h, {
        variant: "secondary",
        onPress: ParticipantPageMessage.ClickedChangeAnswer({ pollId: poll.id })
      }).children("Change answer")
    )
  )
})

const participantView = ParticipantPageDef.fragment((h, { model, view }: {
  readonly view: ParticipantView
  readonly model: ParticipantPageModel
}) =>
  ParticipantView.match(view, {
    SignedOut: () => invalidLink(h, SIGNED_OUT),
    NotJoined: () => invalidLink(h, INVALID_LINK),
    Joined: ({ snapshot }) =>
      Option.match(Option.fromNullishOr(snapshot.activePoll), {
        onNone: () => waiting(h),
        onSome: (poll) => {
          if (showsResults({ poll, snapshot }, model)) {
            return resultsCard(h, { poll, snapshot })
          } else if (poll.kind === "wordCloud") {
            return entryForm(h, { poll, snapshot, model })
          } else {
            return optionsForm(h, { poll, snapshot })
          }
        }
      })
  })
)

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
export const ParticipantPageNoDeps = ParticipantPageDef.make({
  init: ($) => {
    const model = (join: JoinAttempt): ParticipantPageModel => ({
      join,
      maybeEntryDraft: Option.none(),
      maybeEditing: Option.none(),
      maybeFailure: Option.none()
    })

    return Option.match(Option.fromUndefinedOr($.props.route.search.code), {
      onNone: () => model(JoinAttempt.Settled()),
      onSome: (joinCode) =>
        $.set(model(JoinAttempt.Joining())).run(JoinWithCode.make({ joinCode }))
    })
  },
  update: {
    // Drops the code from the address bar, so reloading later reuses the cookie.
    SucceededJoinWithCode: ($) =>
      $.evolve({ join: JoinAttempt.Settled() }).run(
        Router.patchSearch(AppRoute, $.props.route, { code: undefined }).pipe(
          Command.asNoop
        )
      ),

    FailedJoinWithCode: ($) => $.evolve({ join: JoinAttempt.Refused() }),

    ToggledOption: ($, { optionId, pollId }) =>
      $.evolve({ maybeEditing: Option.none(), maybeFailure: Option.none() })
        .run(
          respond({ pollId, response: { optionId } })
        ),

    UpdatedEntry: ($, { pollId, text }) =>
      $.evolve({
        maybeEntryDraft: Option.some({ pollId, text }),
        maybeFailure: Option.none()
      }),

    SubmittedEntryForm: ($, { pollId, text }) =>
      $.evolve({ maybeEditing: Option.none(), maybeFailure: Option.none() })
        .run(
          respond({ pollId, response: { text } })
        ),

    ClickedChangeAnswer: ($, { pollId }) =>
      $.evolve({
        maybeEditing: Option.some(pollId),
        maybeFailure: Option.none()
      }),

    SucceededRespond: ($, { pollId }) =>
      $.evolve({
        maybeEntryDraft: Option.filter((draft) => draft.pollId !== pollId)
      }),

    // Back to the form, where the answer the server kept shows.
    FailedRespond: ($, { failure, pollId }) =>
      $.evolve({
        maybeEditing: Option.some(pollId),
        maybeFailure: Option.some(failure)
      })
  },
  view: (h, model) => {
    // Once this device isn't a Participant, a Response's error is moot.
    const refused = JoinAttempt.is("Refused")(model.join)
    const joined = !refused &&
      Option.isSome(
        AsyncResult.value(h.queries.participant).pipe(
          Option.flatMap(joinedSnapshot)
        )
      )

    const body = refused
      ? invalidLink(h, INVALID_LINK)
      : matchLoadable(h.queries.participant, {
        onLoading: () => h.div.class("card").children("Loading..."),
        onFailure: (message) =>
          h.div.class("card").attr("role", "alert").children(message),
        onValue: (view) => participantView(h, { view, model })
      })

    return h.div
      .class("container")
      .children(
        h.header.class("header").children(h.h1("Effect Days Workshop")),
        Option.match(Option.filter(model.maybeFailure, () => joined), {
          onNone: () => null,
          onSome: (failure) =>
            h.div.class("error").children(actionFailureText(failure))
        }),
        Option.match(
          Option.filter(refreshFailure(h.queries.participant), () => joined),
          {
            onNone: () => null,
            onSome: (message) =>
              h.div.class("error").attr("role", "status").children(
                staleText(message)
              )
          }
        ),
        body
      )
  }
})

export const ParticipantPage = ParticipantPageNoDeps.pipe(
  Component.provide(
    // One `ParticipantWrites` and one `ResultsWrites` behind the queries and `Respond`.
    Layer.mergeAll(
      LiveParticipant.layer,
      LiveResults.layerWithWrites,
      Respond.layer,
      JoinWithCode.layer
    ).pipe(
      Layer.provide([
        ParticipantWrites.layer,
        ResultsWrites.layer,
        LiveStream.layer
      ]),
      Layer.provide(ApiClient.layer)
    )
  )
)
