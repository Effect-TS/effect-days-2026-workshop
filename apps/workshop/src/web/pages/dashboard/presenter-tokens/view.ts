import {
  actionButton,
  appShell,
  icon,
  matchLoadable,
  refreshFailure,
  staleBanner,
  textField
} from "#components"
import { type ActionFailure, actionFailureText } from "#domain"
import type { PresenterToken } from "@workshop/domain"
import { Array, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { CreatePresenterToken, RevokePresenterToken } from "./commands.ts"
import {
  PresenterTokensPageDef,
  PresenterTokensPageMessage
} from "./definition.ts"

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

export const view = PresenterTokensPageDef.view((h, model) => {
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
