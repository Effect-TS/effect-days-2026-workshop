import type { EmbedKey } from "@workshop/domain"
import { Array, Option } from "effect"
import { appShell } from "../ui/AppShell.ts"
import { icon } from "../ui/Icon.ts"
import { latestValue, matchLoadable, refreshFailure, staleBanner } from "../ui/Loadable.ts"
import { button, input } from "../ui/Styles.ts"
import { EmbedKeysPageDef, Message, type Model } from "./definition.ts"

type EmbedKeyStatus = "Active" | "Expired" | "Revoked"

/** What a key's row needs besides the key: the time to judge expiry by, and whether an action is running. */
interface KeyRowContext {
  readonly now: number
  readonly busy: boolean
}

const createButton = EmbedKeysPageDef.fragment((h, busy: boolean) =>
  h.button
    .class(button("primary"))
    .attr("type", "button")
    .disabled(busy)
    .on("click", () => Message.ClickedCreate())
    .children(icon(h, "plus").class("size-3.5"), "Create Embed Key")
)

const intro = EmbedKeysPageDef.fragment((h) =>
  h.div.children(
    h.p.class("eyebrow mb-2").children("slidev"),
    h.h1.class("text-[26px] leading-tight font-semibold tracking-tight").children("Embed Keys"),
    h.p
      .class("mt-2 max-w-2xl text-muted-foreground")
      .children(
        "An Embed Key lets your Slidev deck make a Poll active when you reach its slide, and show the join QR code. Paste it once on the deck's setup slide, in the browser you present from. It expires after 24 hours."
      )
  )
)

const errorAlert = EmbedKeysPageDef.fragment((h, error: string) =>
  h.div
    .class(
      "flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-muted-foreground"
    )
    .attr("role", "alert")
    .children(icon(h, "alert").class("mt-0.5 text-destructive"), error)
)

const newSecretPanel = EmbedKeysPageDef.fragment((h, secret: string) =>
  h.div
    .class("flex flex-col gap-2 rounded-lg border border-brand/40 bg-brand/10 p-4")
    .children(
      h.p.class("font-medium").children("Copy this key now. It won't be shown again."),
      h.input
        .class(input, "font-mono")
        .attr("type", "text")
        .attr("readonly", "")
        .attr("aria-label", "New Embed Key")
        .value(secret)
    )
)

const loadingText = EmbedKeysPageDef.fragment((h) => h.p.class("text-subtle-foreground").children("Loading…"))

const noKeys = EmbedKeysPageDef.fragment((h) =>
  h.div
    .class("rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground")
    .children("No Embed Keys yet.")
)

const keyRow = EmbedKeysPageDef.fragment((h, key: EmbedKey, { now, busy }: KeyRowContext) => {
  const status = embedKeyStatus(key, now)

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
              status === "Active" ? "bg-brand/15 text-brand" : "bg-muted text-subtle-foreground"
            )
            .children(h.span.class("size-1.5 rounded-full bg-current"), status)
        ),
      h.td.class("py-3 pr-3 font-mono text-xs text-muted-foreground").children(`#${key.id}`),
      h.td.class("py-3 pr-3 text-muted-foreground").children(formatTime(key.createdAt)),
      h.td.class("py-3 pr-3 text-muted-foreground").children(formatTime(key.expiresAt)),
      h.td.class("w-px py-3 pr-3 text-right whitespace-nowrap").children(
        status === "Active"
          ? h.button
              .class(button("danger", "sm"))
              .attr("type", "button")
              .disabled(busy)
              .on("click", () => Message.ClickedRevoke({ embedKeyId: key.id }))
              .children("Revoke")
          : null
      )
    )
})

const keysTable = EmbedKeysPageDef.fragment((h, keys: ReadonlyArray<EmbedKey>, row: KeyRowContext) =>
  h.div
    .class("overflow-hidden rounded-lg border border-border bg-card/30")
    .children(
      h.table
        .class("w-full border-collapse")
        .children(
          h.thead.children(
            h.tr
              .class("border-b border-border font-mono text-[11px] text-subtle-foreground")
              .children(
                h.th.class("py-2.5 pr-3 pl-4 text-left font-normal").attr("scope", "col").children("Status"),
                h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Key"),
                h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Created"),
                h.th.class("py-2.5 pr-3 text-left font-normal").attr("scope", "col").children("Expires"),
                h.th.class("py-2.5 pr-3").attr("scope", "col").children(h.span.class("sr-only").children("Actions"))
              )
          ),
          h.tbody.children(...keys.map((key) => keyRow(h, key, row)))
        )
    )
)

const keysSection = EmbedKeysPageDef.fragment((h, model: Model) =>
  h.section.class("flex flex-col gap-3").children(
    h.h2.class("text-[15px] font-semibold tracking-tight").children("Keys"),
    matchLoadable(h.queries.embedKeys, {
      onLoading: () => loadingText(h),
      onFailure: (message) => h.p.class("text-destructive").attr("role", "alert").children(message),
      onValue: (keys) =>
        Array.match(keys, {
          onEmpty: () => noKeys(h),
          onNonEmpty: (keys) =>
            Option.match(model.maybeNow, {
              onNone: () => loadingText(h),
              onSome: (now) => keysTable(h, keys, { now, busy: model.busy })
            })
        })
    })
  )
)

export const view = EmbedKeysPageDef.view((h, model) =>
  appShell(h, {
    section: "embedKeys",
    maybePresentations: latestValue(h.queries.presentations),
    maybeCurrentPresentationId: Option.none(),
    crumbs: ["Embed Keys"],
    onToggleTheme: Message.ClickedToggleTheme(),
    actions: [createButton(h, model.busy)],
    children: [
      Option.match(refreshFailure(h.queries.embedKeys), {
        onNone: () => null,
        onSome: (message) => staleBanner(h, message)
      }),
      h.main.class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10").children(
        h.div.class("flex max-w-4xl flex-col gap-6").children(
          intro(h),
          Option.match(model.maybeError, {
            onNone: () => null,
            onSome: (error) => errorAlert(h, error)
          }),
          Option.match(model.maybeNewSecret, {
            onNone: () => null,
            onSome: (secret) => newSecretPanel(h, secret)
          }),
          h.hr.class("hairline"),
          keysSection(h, model)
        )
      )
    ]
  })
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function embedKeyStatus(key: EmbedKey, now: number): EmbedKeyStatus {
  if (key.revokedAt !== null) {
    return "Revoked"
  }

  return now < key.expiresAt ? "Active" : "Expired"
}

function formatTime(millis: number): string {
  return new Date(millis).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}
