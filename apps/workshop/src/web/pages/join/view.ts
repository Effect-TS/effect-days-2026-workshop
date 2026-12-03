import {
  cardButton,
  matchLoadable,
  refreshFailure,
  resultsView,
  staleText
} from "#components"
import { actionFailureText, ParticipantView } from "#domain"
import {
  MAX_ENTRY_LENGTH,
  type ParticipantPoll,
  type ParticipantSnapshot,
  type ResultsSnapshot
} from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Field, Form, Input, type InputElement, Toggle } from "effect/ui/kit"
import {
  JoinAttempt,
  joinedSnapshot,
  ParticipantPageDef,
  ParticipantPageMessage,
  type ParticipantPageModel
} from "./definition.ts"

const INVALID_LINK =
  "This link isn't valid. Scan the QR code on the screen again."
const SIGNED_OUT =
  "The Join Code has changed. Scan the QR code on the screen again."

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

/**
 * One of a Poll's options: the kit's `Toggle`, pressed while it's the
 * Participant's answer. Pressing it sends `onPress` either way, so pressing
 * the answer again sends it again.
 */
const choiceToggle = ParticipantPageDef.fragment((
  h,
  { onPress, pressed }: {
    readonly pressed: boolean
    readonly onPress: ParticipantPageMessage
  }
) =>
  Toggle(h, {
    props: { pressed },
    onToggle: () => onPress
  }).class("answer-option")
)

/**
 * A text input named by a visually hidden label: the kit's `Field` and
 * `Input`. The input sits in its container's layout on its own, styled by
 * the container (`.entry-form input`).
 */
const cardTextField = ParticipantPageDef.fragment((h, options: {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly onUpdate: (value: string) => ParticipantPageMessage
  /** The caller's `h.input`, with its own attributes. */
  readonly element: InputElement<ParticipantPageMessage>
}) =>
  Field(h, {
    key: options.key,
    view: (field) =>
      field.root(h.div.class("contents")).children(
        field.label(h.label.class("visually-hidden")).children(options.label),
        Input(h, {
          element: field.control(options.element),
          props: { value: options.value },
          onUpdate: ({ value }) => options.onUpdate(value)
        }).attr("type", "text")
      )
  })
)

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
        choiceToggle(h, {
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
          cardTextField(h, {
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
          cardButton(h, { variant: "primary", type: "submit" }).children(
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

/** The Poll's results, with a note while they're hidden. */
const answerResults = ParticipantPageDef.fragment((
  h,
  results: ResultsSnapshot
) =>
  results.hidden
    ? h.div.children(
      resultsView(h, results),
      h.p.class("notice").children(
        "Results show here once the Facilitator reveals them."
      )
    )
    : resultsView(h, results)
)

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
  const maybeRefreshFailure = refreshFailure(h.queries.results)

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
        onSome: (results) => answerResults(h, results)
      })
    }),
    Option.isSome(maybeRefreshFailure) &&
      h.p.class("notice").attr("role", "status").children(
        staleText(maybeRefreshFailure.value)
      ),
    h.div.class("actions").children(
      cardButton(h, {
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

export const view = ParticipantPageDef.view((h, model) => {
  // Once this device isn't a Participant, a Response's error is moot.
  const refused = JoinAttempt.is("Refused")(model.join)
  const joined = !refused &&
    Option.isSome(
      AsyncResult.value(h.queries.participant).pipe(
        Option.flatMap(joinedSnapshot)
      )
    )
  const maybeFailure = Option.filter(model.maybeFailure, () => joined)
  const maybeRefreshFailure = Option.filter(
    refreshFailure(h.queries.participant),
    () => joined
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
      Option.isSome(maybeFailure) &&
        h.div.class("error").children(actionFailureText(maybeFailure.value)),
      Option.isSome(maybeRefreshFailure) &&
        h.div.class("error").attr("role", "status").children(
          staleText(maybeRefreshFailure.value)
        ),
      body
    )
})
