import { matchLoadable, refreshFailure, staleText } from "#components"
import { actionFailureText, type Countdown, ParticipantView } from "#domain"
import {
  MAX_ENTRY_LENGTH,
  type ParticipantPoll,
  type ParticipantSnapshot
} from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import {
  Button,
  Field,
  Form,
  Input,
  type InputElement,
  Toggle
} from "effect/ui/kit"
import { cardClass, noteClass, questionClass } from "./card.ts"
import { countdownBar, pollCountdown, timeIsUp } from "./countdown.ts"
import {
  JoinAttempt,
  joinedSnapshot,
  ParticipantPageDef,
  ParticipantPageMessage,
  type ParticipantPageModel
} from "./definition.ts"
import { resultsCard } from "./results.ts"

const INVALID_LINK =
  "This link isn't valid. Scan the QR code on the screen again."
const SIGNED_OUT =
  "The Join Code has changed. Scan the QR code on the screen again."

const errorClass =
  "mb-3 rounded-xl border border-destructive/35 bg-destructive/10 px-3.5 py-3 text-[14px] text-destructive"
const buttonBase =
  "w-full cursor-pointer rounded-xl border p-[13px] text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-45"

const showsResults = (
  { poll, snapshot }: {
    readonly poll: ParticipantPoll
    readonly snapshot: ParticipantSnapshot
  },
  model: ParticipantPageModel
): boolean =>
  snapshot.response?.pollId === poll.id &&
  !Option.contains(model.maybeEditing, poll.id)

const optionKey = (index: number): string => String.fromCharCode(65 + index)

const choiceToggle = ParticipantPageDef.fragment((
  h,
  { disabled, index, label, onPress, pressed }: {
    readonly index: number
    readonly label: string
    readonly pressed: boolean
    readonly disabled: boolean
    readonly onPress: ParticipantPageMessage
  }
) =>
  Toggle(h, {
    props: { pressed, disabled },
    onToggle: () => onPress
  })
    .class(
      "group flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border-strong bg-transparent px-3.5 py-[13px] text-left text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent data-pressed:border-brand data-pressed:bg-brand/10"
    )
    .children(
      h.span
        .attr("aria-hidden", "true")
        .class(
          "grid size-[26px] shrink-0 place-items-center rounded-[7px] border border-border-strong font-mono text-[12px] text-muted-foreground transition-colors group-data-pressed:border-brand group-data-pressed:bg-brand group-data-pressed:font-bold group-data-pressed:text-zinc-900"
        )
        .children(optionKey(index)),
      h.span
        .class("min-w-0 flex-1 text-[15.5px] font-medium")
        .children(label),
      h.span
        .attr("aria-hidden", "true")
        .class(
          "grid size-5 shrink-0 place-items-center rounded-full border-2 border-border-strong transition-colors group-data-pressed:border-brand group-data-pressed:bg-brand"
        )
        .children(
          h.span.class(
            "hidden size-2 rounded-full bg-background group-data-pressed:block"
          )
        )
    )
)

const primaryButton = ParticipantPageDef.fragment((h, disabled: boolean) =>
  Button(h, { props: { type: "submit", disabled } }).class(
    buttonBase,
    "border-foreground bg-foreground text-background hover:opacity-90"
  )
)

const entryField = ParticipantPageDef.fragment((h, options: {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly onUpdate: (value: string) => ParticipantPageMessage
  readonly element: InputElement<ParticipantPageMessage>
}) =>
  Field(h, {
    key: options.key,
    view: (field) =>
      field.root(h.div.class("contents")).children(
        field.label(h.label.class("sr-only")).children(options.label),
        Input(h, {
          element: field.control(options.element),
          props: { value: options.value },
          onUpdate: ({ value }) => options.onUpdate(value)
        })
          .attr("type", "text")
          .class(
            "w-full rounded-xl border border-border-strong bg-transparent p-3.5 text-[17px] text-foreground transition-colors placeholder:text-subtle-foreground focus:border-brand focus:ring-3 focus:ring-brand/22 focus:outline-none"
          )
      )
  })
)

const messageCard = ParticipantPageDef.fragment((
  h,
  { heading, text }: { readonly heading: string; readonly text: string }
) =>
  h.div
    .class(cardClass)
    .children(
      h.h2
        .class(questionClass)
        .children(heading),
      h.p
        .class("text-[15px] text-muted-foreground")
        .children(text)
    )
)

const answerNote = (
  { answered, maybeCountdown }: {
    readonly answered: boolean
    readonly maybeCountdown: Option.Option<Countdown>
  },
  text: { readonly unanswered: string; readonly answered: string }
): string => {
  if (timeIsUp(maybeCountdown)) {
    return answered
      ? "Your answer was counted."
      : "This Poll is closing. Answers are no longer counted."
  } else if (!answered) {
    return text.unanswered
  } else if (Option.isSome(maybeCountdown)) {
    return `${text.answered} You can change it until time runs out.`
  } else {
    return text.answered
  }
}

const optionsForm = ParticipantPageDef.fragment((
  h,
  { maybeCountdown, poll, snapshot }: {
    readonly poll: ParticipantPoll
    readonly snapshot: ParticipantSnapshot
    readonly maybeCountdown: Option.Option<Countdown>
  }
) => {
  const locked = timeIsUp(maybeCountdown)
  const maybeChosen = Option.fromNullishOr(snapshot.response).pipe(
    Option.filter((response) => response.pollId === poll.id),
    Option.flatMapNullishOr((response) => response.optionId)
  )

  return h.div
    .class(cardClass)
    .children(
      Option.isSome(maybeCountdown) && countdownBar(h, maybeCountdown.value),
      h.h2
        .class(questionClass)
        .children(poll.question),
      h.div
        .class("flex flex-col gap-2.5")
        .children(
          Array.map(poll.options, (option, index) =>
            choiceToggle(h, {
              index,
              label: option.label,
              pressed: Option.contains(maybeChosen, option.id),
              disabled: locked,
              onPress: ParticipantPageMessage.ToggledOption({
                pollId: poll.id,
                optionId: option.id
              })
            }))
        ),
      h.p
        .class("mt-3.5", noteClass)
        .children(
          answerNote({ answered: Option.isSome(maybeChosen), maybeCountdown }, {
            unanswered: "Tap an option to answer.",
            answered: "Tap another option to change your answer."
          })
        )
    )
})

const entryForm = ParticipantPageDef.fragment((
  h,
  { maybeCountdown, model, poll, snapshot }: {
    readonly poll: ParticipantPoll
    readonly snapshot: ParticipantSnapshot
    readonly model: ParticipantPageModel
    readonly maybeCountdown: Option.Option<Countdown>
  }
) => {
  const locked = timeIsUp(maybeCountdown)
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

  return h.div
    .class(cardClass)
    .children(
      Option.isSome(maybeCountdown) && countdownBar(h, maybeCountdown.value),
      h.h2
        .class(questionClass)
        .children(poll.question),
      Form(h, {
        onEmit: () =>
          ParticipantPageMessage.SubmittedEntryForm({ pollId: poll.id, text }),
        view: (form) =>
          form.root(h.form).children(
            entryField(h, {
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
            h.div
              .class(
                "mt-2 mb-4 flex items-center justify-between gap-3 text-[12px] text-subtle-foreground"
              )
              .children(
                h.span.children("One word or a short phrase"),
                h.span
                  .class("font-mono tabular-nums")
                  .children(`${text.length}/${MAX_ENTRY_LENGTH}`)
              ),
            primaryButton(h, locked).children(
              Option.isNone(maybeSaved) ? "Send" : "Update"
            )
          )
      }),
      (Option.isSome(maybeSaved) || locked) &&
        h.p
          .class("mt-3.5", noteClass)
          .children(
            answerNote(
              { answered: Option.isSome(maybeSaved), maybeCountdown },
              {
                unanswered: "",
                answered: "Sent. Edit it and press Update to change it."
              }
            )
          )
    )
})

const participantView = ParticipantPageDef.fragment((h, { model, view }: {
  readonly view: ParticipantView
  readonly model: ParticipantPageModel
}) =>
  ParticipantView.match(view, {
    SignedOut: () =>
      messageCard(h, { heading: "Can't join", text: SIGNED_OUT }),
    NotJoined: () =>
      messageCard(h, { heading: "Can't join", text: INVALID_LINK }),
    Joined: ({ snapshot }) =>
      Option.match(Option.fromNullishOr(snapshot.activePoll), {
        onNone: () =>
          messageCard(h, {
            heading: "You're in",
            text: "Waiting for the next Poll. Keep this page open."
          }),
        onSome: (poll) => {
          const maybeCountdown = pollCountdown(poll, model)
          if (showsResults({ poll, snapshot }, model)) {
            return resultsCard(h, { poll, snapshot, maybeCountdown })
          } else if (poll.kind === "wordCloud") {
            return entryForm(h, { poll, snapshot, model, maybeCountdown })
          } else {
            return optionsForm(h, { poll, snapshot, maybeCountdown })
          }
        }
      })
  })
)

const pageHeader = ParticipantPageDef.fragment((h, live: boolean) =>
  h.header
    .class("mb-4 flex items-center justify-between gap-3")
    .children(
      h.h1
        .class(
          "flex items-center gap-2 text-[13px] font-medium text-muted-foreground"
        )
        .children(
          live
            ? [h.span.class("live-dot"), "Live poll"]
            : ["Effect Days Workshop"]
        ),
      h.span
        .class("font-mono text-[11.5px] text-subtle-foreground")
        .children("effect days")
    )
)

export const view = ParticipantPageDef.view((h, model) => {
  const refused = JoinAttempt.is("Refused")(model.join)
  const maybeSnapshot = refused
    ? Option.none()
    : AsyncResult.value(h.queries.participant).pipe(
      Option.flatMap(joinedSnapshot)
    )
  const joined = Option.isSome(maybeSnapshot)
  const live = Option.exists(
    maybeSnapshot,
    (snapshot) => snapshot.activePoll != null
  )
  const maybeFailure = Option.filter(model.maybeFailure, () => joined)
  const maybeRefreshFailure = Option.filter(
    refreshFailure(h.queries.participant),
    () => joined
  )

  const body = refused
    ? messageCard(h, { heading: "Can't join", text: INVALID_LINK })
    : matchLoadable(h.queries.participant, {
      onLoading: () =>
        h.div
          .class(cardClass, "text-muted-foreground")
          .children("Loading..."),
      onFailure: (message) =>
        h.div
          .class(cardClass, "text-destructive")
          .attr("role", "alert")
          .children(message),
      onValue: (view) => participantView(h, { view, model })
    })

  return h.div
    .class(
      "participant min-h-dvh bg-background font-sans leading-normal text-foreground antialiased"
    )
    .children(
      h.div
        .class("mx-auto max-w-md px-[17px] pt-4 pb-8")
        .children(
          pageHeader(h, live),
          Option.isSome(maybeFailure) &&
            h.div
              .class(errorClass)
              .children(actionFailureText(maybeFailure.value)),
          Option.isSome(maybeRefreshFailure) &&
            h.div
              .class(errorClass)
              .attr("role", "status")
              .children(staleText(maybeRefreshFailure.value)),
          body
        )
    )
})
