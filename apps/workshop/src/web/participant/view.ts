import {
  MAX_ENTRY_LENGTH,
  type ParticipantPoll,
  type PollId,
  type ParticipantResponse,
  type ParticipantSnapshot,
  type PollOption,
  type ResultsSnapshot
} from "@workshop/domain"
import { Array, Option } from "effect"
import { ParticipantView } from "../Queries.ts"
import { resultsView } from "../ResultsView.ts"
import { latestValue, matchLoadable, refreshFailure, staleText } from "../ui/Loadable.ts"
import { type EntryDraft, joinedSnapshot, Message, type Model, ParticipantPageDef } from "./definition.ts"

const INVALID_LINK = "This link isn't valid. Scan the QR code on the screen again."

const SIGNED_OUT = "The Join Code has changed. Scan the QR code on the screen again."

const invalidLink = ParticipantPageDef.fragment((h, notice: string) =>
  h.div.class("card").children(h.h2("Can't join"), h.p.class("notice").children(notice))
)

const waiting = ParticipantPageDef.fragment((h) =>
  h.div
    .class("card waiting")
    .children(h.h2("You're in"), h.p.class("notice").children("Waiting for the next Poll. Keep this page open."))
)

const optionsForm = ParticipantPageDef.fragment((h, poll: ParticipantPoll, snapshot: ParticipantSnapshot) => {
  const maybeChosen = chosenOption(poll, responseTo(poll, snapshot))
  const isChosen = (option: PollOption) => Option.exists(maybeChosen, (chosen) => chosen.id === option.id)

  return h.div.class("card").children(
    h.h2(poll.question),
    h.div.class("answer-options").children(
      ...poll.options.map((option) =>
        h.button
          .class(isChosen(option) ? "answer-option chosen" : "answer-option")
          .attr("type", "button")
          .attr("aria-pressed", isChosen(option) ? "true" : "false")
          .on("click", () => Message.ChoseOption({ pollId: poll.id, optionId: option.id }))
          .children(option.label)
      )
    ),
    Option.match(maybeChosen, {
      onNone: () => h.p.class("notice").children("Tap an option to answer."),
      onSome: (chosen) => h.p.class("notice").children(`Your answer: ${chosen.label}. Tap another option to change it.`)
    })
  )
})

const entryForm = ParticipantPageDef.fragment(
  (h, poll: ParticipantPoll, { snapshot, maybeEntryDraft }: EntryFormState) => {
    const maybeSaved = Option.flatMapNullishOr(responseTo(poll, snapshot), (response) => response.text)
    const text = maybeEntryDraft.pipe(
      Option.filter((draft) => draft.pollId === poll.id),
      Option.map((draft) => draft.text),
      Option.orElse(() => maybeSaved),
      Option.getOrElse(() => "")
    )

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
            .children(Option.isNone(maybeSaved) ? "Send" : "Update")
        ),
      Option.match(maybeSaved, {
        onNone: () => h.p.class("notice").children(`Up to ${MAX_ENTRY_LENGTH} characters.`),
        onSome: (saved) => h.p.class("notice").children(`Your answer: ${saved}.`)
      })
    )
  }
)

const responseForm = ParticipantPageDef.fragment((h, poll: ParticipantPoll, state: EntryFormState) =>
  poll.kind === "wordCloud" ? entryForm(h, poll, state) : optionsForm(h, poll, state.snapshot)
)

const pollResults = ParticipantPageDef.fragment((h, maybeResults: Option.Option<ResultsSnapshot>) =>
  Option.match(maybeResults, {
    onNone: () => h.p.class("notice").children("This Poll's results aren't available."),
    onSome: (results) =>
      results.hidden
        ? h.div.children(
            resultsView(h, results),
            h.p.class("notice").children("Results show here once the Facilitator reveals them.")
          )
        : resultsView(h, results)
  })
)

const resultsCard = ParticipantPageDef.fragment((h, poll: ParticipantPoll, snapshot: ParticipantSnapshot) =>
  h.div.class("card").children(
    h.h2(poll.question),
    h.p.class("notice").children(`Your answer: ${Option.getOrElse(answerLabel(poll, snapshot), () => "")}`),
    matchLoadable(h.queries.results, {
      onLoading: () => h.p.class("notice").children("Loading results..."),
      onFailure: (message) => h.p.class("notice").attr("role", "alert").children(message),
      onValue: (maybeResults) => pollResults(h, maybeResults)
    }),
    Option.match(refreshFailure(h.queries.results), {
      onNone: () => null,
      onSome: (message) => h.p.class("notice").attr("role", "status").children(staleText(message))
    }),
    h.div.class("actions").children(
      h.button
        .class("button secondary")
        .attr("type", "button")
        .on("click", () => Message.ClickedChangeAnswer({ pollId: poll.id }))
        .children("Change answer")
    )
  )
)

const joinedScreen = ParticipantPageDef.fragment((h, snapshot: ParticipantSnapshot, model: Model) =>
  Option.match(Option.fromNullishOr(snapshot.activePoll), {
    onNone: () => waiting(h),
    onSome: (poll) =>
      showsResults(poll, { snapshot, maybeEditing: model.maybeEditing })
        ? resultsCard(h, poll, snapshot)
        : responseForm(h, poll, { snapshot, maybeEntryDraft: model.maybeEntryDraft })
  })
)

const participantScreen = ParticipantPageDef.fragment((h, model: Model) =>
  matchLoadable(h.queries.participant, {
    onLoading: () => h.div.class("card").children("Loading..."),
    onFailure: (message) => h.div.class("card").attr("role", "alert").children(message),
    onValue: (participantView) =>
      ParticipantView.match(participantView, {
        SignedOut: () => invalidLink(h, SIGNED_OUT),

        NotJoined: () => invalidLink(h, INVALID_LINK),

        Joined: ({ snapshot }) => joinedScreen(h, snapshot, model)
      })
  })
)

export const view = ParticipantPageDef.view((h, model) => {
  // Once this device isn't a Participant, a Response's error is moot.
  const joined =
    !h.props.joinFailed && Option.isSome(Option.flatMap(latestValue(h.queries.participant), joinedSnapshot))
  const maybeError = joined ? model.maybeError : Option.none()
  const maybeRefreshFailure = joined ? refreshFailure(h.queries.participant) : Option.none()

  return h.div.class("container").children(
    h.header.class("header").children(h.h1("Effect Days Workshop")),
    Option.match(maybeError, {
      onNone: () => null,
      onSome: (error) => h.div.class("error").children(error)
    }),
    Option.match(maybeRefreshFailure, {
      onNone: () => null,
      onSome: (message) => h.div.class("error").attr("role", "status").children(staleText(message))
    }),
    h.props.joinFailed ? invalidLink(h, INVALID_LINK) : participantScreen(h, model)
  )
})

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** What the Word Cloud entry form needs besides its Poll: the saved answer and the entry being typed. */
interface EntryFormState {
  readonly snapshot: ParticipantSnapshot
  readonly maybeEntryDraft: Option.Option<EntryDraft>
}

/** The Participant's Response to `poll`, if they have answered it. */
function responseTo(poll: ParticipantPoll, snapshot: ParticipantSnapshot): Option.Option<ParticipantResponse> {
  return Option.fromNullishOr(snapshot.response).pipe(Option.filter((response) => response.pollId === poll.id))
}

/** The option of `poll` that `maybeResponse` chose, if any. */
function chosenOption(
  poll: ParticipantPoll,
  maybeResponse: Option.Option<ParticipantResponse>
): Option.Option<PollOption> {
  return maybeResponse.pipe(
    Option.flatMapNullishOr((response) => response.optionId),
    Option.flatMap((optionId) => Array.findFirst(poll.options, (option) => option.id === optionId))
  )
}

/** The Participant's answer to `poll` in words: their entry, or the label of the option they chose. */
function answerLabel(poll: ParticipantPoll, snapshot: ParticipantSnapshot): Option.Option<string> {
  const maybeResponse = responseTo(poll, snapshot)

  return poll.kind === "wordCloud"
    ? Option.flatMapNullishOr(maybeResponse, (response) => response.text)
    : Option.map(chosenOption(poll, maybeResponse), (option) => option.label)
}

/** True when the Participant has answered `poll` and isn't changing their answer: the page shows results. */
function showsResults(
  poll: ParticipantPoll,
  { snapshot, maybeEditing }: { readonly snapshot: ParticipantSnapshot; readonly maybeEditing: Option.Option<PollId> }
): boolean {
  return Option.isSome(responseTo(poll, snapshot)) && !Option.contains(maybeEditing, poll.id)
}
