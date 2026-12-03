import { ActionFailure } from "#domain"
import { LiveResults } from "#queries"
import { PollId } from "@workshop/domain"
import { Schema } from "effect"
import { type Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const ResultsPageProps = Schema.Struct({ pollId: PollId })
export type ResultsPageProps = typeof ResultsPageProps.Type

export const ResultsPageModel = Schema.Struct({
  /** Why the last Poll action failed, shown until the next one starts. */
  maybeFailure: Schema.Option(ActionFailure)
})
export type ResultsPageModel = typeof ResultsPageModel.Type

export const ResultsPageMessage = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedClose: {},
  ClickedHide: { text: Schema.String },
  ClickedReveal: {},
  FailedPollAction: { failure: ActionFailure }
})
export type ResultsPageMessage = typeof ResultsPageMessage.Type

export const ResultsPageDef = Html.component({
  name: "ResultsPage",
  props: ResultsPageProps,
  model: ResultsPageModel,
  message: ResultsPageMessage,
  queries: {
    results: {
      query: LiveResults,
      args: ({ props }) => ({ pollId: props.pollId })
    }
  }
})

/** `$` in the page's update handlers, for the update helpers they compose. */
export type ResultsPageUpdate = Component.Update<
  ResultsPageModel,
  ResultsPageMessage,
  never,
  ResultsPageProps,
  { readonly results: Component.QueryOne<typeof LiveResults> }
>
