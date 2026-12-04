import { ToggleTheme } from "#commands"
import {
  actionButton,
  appShell,
  icon,
  matchLoadable,
  refreshFailure,
  staleBanner,
  textField
} from "#components"
import { ActionFailure, actionFailureText } from "#domain"
import { GetPresentations, GetPresenterTokens } from "#queries"
import { annotated, ApiClient, failingWithActionFailure } from "#services"
import { type PresenterToken, PresenterTokenId } from "@workshop/domain"
import {
  Array,
  Clock,
  Effect,
  Layer,
  Option,
  Schedule,
  Schema,
  Stream
} from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const PresenterTokensPageModel = Schema.Struct({
  maybeNewSecret: Schema.Option(Schema.String),
  maybeFailure: Schema.Option(ActionFailure),
  maybeNow: Schema.Option(Schema.Int)
})
export type PresenterTokensPageModel = typeof PresenterTokensPageModel.Type

export const PresenterTokensPageMessage = UiSchema.TaggedEnum({
  ClickedCreate: {},
  ClickedRevoke: { presenterTokenId: PresenterTokenId },
  ClickedToggleTheme: {},
  TickedClock: { now: Schema.Int },
  SucceededCreatePresenterToken: { secret: Schema.String },
  FailedCreatePresenterToken: { failure: ActionFailure },
  FailedRevokePresenterToken: { failure: ActionFailure }
})
export type PresenterTokensPageMessage = typeof PresenterTokensPageMessage.Type

export const PresenterTokensPageDef = Html.component({
  name: "PresenterTokensPage",
  model: PresenterTokensPageModel,
  message: PresenterTokensPageMessage,
  queries: {
    presenterTokens: { query: GetPresenterTokens, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})

export type PresenterTokensPageUpdate = Component.Update<
  PresenterTokensPageModel,
  PresenterTokensPageMessage,
  never,
  {},
  {
    readonly presenterTokens: Component.QueryOne<typeof GetPresenterTokens>
    readonly presentations: Component.QueryOne<typeof GetPresentations>
  }
>

const init = PresenterTokensPageDef.init(() => ({
  maybeNewSecret: Option.none(),
  maybeFailure: Option.none(),
  maybeNow: Option.none()
}))

export class CreatePresenterToken
  extends Command.Service<CreatePresenterToken>()(
    "presenter-tokens/CreatePresenterToken",
    {
      args: {},
      success: PresenterTokensPageMessage,
      invalidates: () => [GetPresenterTokens]
    }
  )
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return () =>
        client.facilitator
          .createPresenterToken()
          .pipe(
            failingWithActionFailure,
            Effect.match({
              onSuccess: ({ secret }) =>
                PresenterTokensPageMessage.SucceededCreatePresenterToken({
                  secret
                }),
              onFailure: (failure) =>
                PresenterTokensPageMessage.FailedCreatePresenterToken({
                  failure
                })
            })
          )
    })
  )
}

export class RevokePresenterToken
  extends Command.Service<RevokePresenterToken>()(
    "presenter-tokens/RevokePresenterToken",
    {
      args: { presenterTokenId: PresenterTokenId },
      error: ActionFailure,
      invalidates: () => [GetPresenterTokens]
    }
  )
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presenterTokenId }) =>
        client.facilitator
          .revokePresenterToken({ params: { presenterTokenId } })
          .pipe(
            failingWithActionFailure,
            annotated({ "workshop.presenter_token.id": presenterTokenId })
          )
    })
  )
}

const startedAction = ($: PresenterTokensPageUpdate) =>
  $.evolve({ maybeFailure: Option.none() })

const failedAction = ($: PresenterTokensPageUpdate, failure: ActionFailure) =>
  $.evolve({ maybeFailure: Option.some(failure) })

const update = PresenterTokensPageDef.update({
  ClickedCreate: ($) =>
    startedAction($)
      .evolve({ maybeNewSecret: Option.none() })
      .run(CreatePresenterToken.make({})),

  ClickedRevoke: ($, { presenterTokenId }) =>
    startedAction($).run(
      RevokePresenterToken.make({ presenterTokenId }).pipe(
        Command.match({
          onSuccess: () => Component.noop,
          onFailure: (failure) =>
            PresenterTokensPageMessage.FailedRevokePresenterToken({ failure })
        })
      )
    ),

  ClickedToggleTheme: ($) => $.run(ToggleTheme.make({}).pipe(Command.asNoop)),

  TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) }),

  SucceededCreatePresenterToken: ($, { secret }) =>
    $.evolve({ maybeNewSecret: Option.some(secret) }),

  FailedCreatePresenterToken: ($, { failure }) => failedAction($, failure),

  FailedRevokePresenterToken: ($, { failure }) => failedAction($, failure)
})

const CLOCK_INTERVAL = "30 seconds"

const subscriptions = PresenterTokensPageDef.subscriptions(() => [
  Subscription.make(
    "clock",
    Stream.fromEffectSchedule(
      Clock.currentTimeMillis,
      Schedule.spaced(CLOCK_INTERVAL)
    ).pipe(
      Stream.map((now) => PresenterTokensPageMessage.TickedClock({ now }))
    )
  )
])

type PresenterTokenStatus = "Active" | "Expired" | "Revoked"

const presenterTokenStatus = (
  key: PresenterToken,
  { now }: { readonly now: number }
): PresenterTokenStatus => {
  if (key.revokedAt !== null) {
    return "Revoked"
  } else if (now < key.expiresAt) {
    return "Active"
  } else {
    return "Expired"
  }
}

const formatTime = (millis: number): string =>
  new Date(millis).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  })

const keyRow = PresenterTokensPageDef.fragment(
  (h, key: PresenterToken, { busy, now }: {
    readonly now: number
    readonly busy: boolean
  }) => {
    const status = presenterTokenStatus(key, { now })

    return h.tr
      .key(String(key.id))
      .class("border-b border-border last:border-b-0")
      .children(
        h.td
          .class("py-3 pr-3 pl-4")
          .children(
            h.span
              .class(
                "inline-flex h-[22px] items-center gap-1.5 rounded-sm px-2 font-mono text-[11px]",
                status === "Active"
                  ? "bg-brand/15 text-brand"
                  : "bg-muted text-subtle-foreground"
              )
              .children(
                h.span.class("size-1.5 rounded-full bg-current"),
                status
              )
          ),
        h.td
          .class("py-3 pr-3 font-mono text-xs text-muted-foreground")
          .children(`#${key.id}`),
        h.td
          .class("py-3 pr-3 text-muted-foreground")
          .children(formatTime(key.createdAt)),
        h.td
          .class("py-3 pr-3 text-muted-foreground")
          .children(formatTime(key.expiresAt)),
        h.td
          .class("w-px py-3 pr-3 text-right whitespace-nowrap")
          .children(
            status === "Active" &&
              actionButton(h, {
                variant: "danger",
                size: "sm",
                disabled: busy,
                onPress: PresenterTokensPageMessage.ClickedRevoke({
                  presenterTokenId: key.id
                })
              }).children("Revoke")
          )
      )
  }
)

const keysTable = PresenterTokensPageDef.fragment((
  h,
  keys: ReadonlyArray<PresenterToken>,
  context: {
    readonly now: number
    readonly busy: boolean
  }
) =>
  h.div
    .class("overflow-hidden rounded-lg border border-border bg-card/30")
    .children(
      h.table
        .class("w-full border-collapse")
        .children(
          h.thead.children(
            h.tr
              .class(
                "border-b border-border font-mono text-[11px] text-subtle-foreground"
              )
              .children(
                h.th
                  .class("py-2.5 pr-3 pl-4 text-left font-normal")
                  .attr("scope", "col")
                  .children("Status"),
                h.th
                  .class("py-2.5 pr-3 text-left font-normal")
                  .attr("scope", "col")
                  .children("Key"),
                h.th
                  .class("py-2.5 pr-3 text-left font-normal")
                  .attr("scope", "col")
                  .children("Created"),
                h.th
                  .class("py-2.5 pr-3 text-left font-normal")
                  .attr("scope", "col")
                  .children("Expires"),
                h.th
                  .class("py-2.5 pr-3")
                  .attr("scope", "col")
                  .children(
                    h.span
                      .class("sr-only")
                      .children("Actions")
                  )
              )
          ),
          h.tbody.children(Array.map(keys, (key) => keyRow(h, key, context)))
        )
    )
)

const intro = PresenterTokensPageDef.fragment((h) =>
  h.div.children(
    h.p
      .class("eyebrow mb-2")
      .children("slidev"),
    h.h1
      .class("text-[26px] leading-tight font-semibold tracking-tight")
      .children("Presenter Tokens"),
    h.p
      .class("mt-2 max-w-2xl text-muted-foreground")
      .children(
        "A Presenter Token lets your Slidev deck make a Poll active when you reach its slide, and show the join QR code. Paste it once on the deck's setup slide, in the browser you present from. It expires after 24 hours."
      )
  )
)

const failureAlert = PresenterTokensPageDef.fragment((
  h,
  failure: ActionFailure
) =>
  h.div
    .class(
      "flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-muted-foreground"
    )
    .attr("role", "alert")
    .children(
      icon(h, "alert").class("mt-0.5 text-destructive"),
      actionFailureText(failure)
    )
)

const newSecret = PresenterTokensPageDef.fragment((h, secret: string) =>
  h.div
    .class(
      "flex flex-col gap-2 rounded-lg border border-brand/40 bg-brand/10 p-4"
    )
    .children(
      h.p
        .class("font-medium")
        .children("Copy this key now. It won't be shown again."),
      textField(h, {
        key: "newSecret",
        label: "New Presenter Token",
        hiddenLabel: true,
        value: secret,
        element: h.input.class("font-mono")
      })
    )
)

const view = PresenterTokensPageDef.view((h, model) => {
  const busy = h.isRunning(CreatePresenterToken) ||
    h.isRunning(RevokePresenterToken)

  const keys = matchLoadable(h.queries.presenterTokens, {
    onLoading: () =>
      h.p
        .class("text-subtle-foreground")
        .children("Loading…"),
    onFailure: (message) =>
      h.p
        .class("text-destructive")
        .attr("role", "alert")
        .children(message),
    onValue: (value) =>
      Array.match(value, {
        onEmpty: () =>
          h.div
            .class(
              "rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground"
            )
            .children("No Presenter Tokens yet."),
        onNonEmpty: (keys) =>
          Option.match(model.maybeNow, {
            onNone: () =>
              h.p
                .class("text-subtle-foreground")
                .children("Loading…"),
            onSome: (now) => keysTable(h, keys, { now, busy })
          })
      })
  })

  return appShell(h, {
    section: "presenterTokens",
    maybePresentations: AsyncResult.value(h.queries.presentations),
    maybeCurrentPresentationId: Option.none(),
    crumbs: ["Presenter Tokens"],
    onToggleTheme: PresenterTokensPageMessage.ClickedToggleTheme(),
    actions: [
      actionButton(h, {
        variant: "primary",
        disabled: busy,
        onPress: PresenterTokensPageMessage.ClickedCreate()
      })
        .children(icon(h, "plus").class("size-3.5"), "Create Presenter Token")
    ],
    children: [
      staleBanner(h, refreshFailure(h.queries.presenterTokens)),
      h.main
        .class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10")
        .children(
          h.div
            .class("flex max-w-4xl flex-col gap-6")
            .children(
              intro(h),
              Option.isSome(model.maybeFailure) &&
                failureAlert(h, model.maybeFailure.value),
              Option.isSome(model.maybeNewSecret) &&
                newSecret(h, model.maybeNewSecret.value),
              h.hr.class("hairline"),
              h.section
                .class("flex flex-col gap-3")
                .children(
                  h.h2
                    .class("text-[15px] font-semibold tracking-tight")
                    .children("Keys"),
                  keys
                )
            )
        )
    ]
  })
})

export const PresenterTokensPageNoDeps = PresenterTokensPageDef.make({
  init,
  update,
  subscriptions,
  view
})

export const PresenterTokensPage = PresenterTokensPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetPresenterTokens.layer,
      GetPresentations.layer,
      CreatePresenterToken.layer,
      RevokePresenterToken.layer,
      ToggleTheme.layer
    ).pipe(Layer.provide(ApiClient.layer))
  )
)
