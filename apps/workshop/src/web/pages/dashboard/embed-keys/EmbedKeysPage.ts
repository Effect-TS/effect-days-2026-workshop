import { ActionButton } from "#components/ActionButton"
import { AppShell } from "#components/AppShell"
import { Icon } from "#components/Icon"
import {
  matchLoadable,
  refreshFailure,
  StaleBanner
} from "#components/Loadable"
import { TextField } from "#components/TextField"
import {
  Action,
  ActionFailure,
  actionFailureText,
  isRunning
} from "#domain/Action"
import { GetEmbedKeys } from "#queries/GetEmbedKeys"
import { GetPresentations } from "#queries/GetPresentations"
import { type EmbedKey, EmbedKeyId } from "@workshop/domain"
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
import {
  Command,
  Component,
  Subscription,
  UiSchema,
  type UiStruct
} from "effect/ui"
import { Html } from "effect/ui/html"
import {
  ApiClient,
  failingWithActionFailure
} from "../../../api/services/ApiClient.ts"
import { annotated } from "../../../telemetry/Spans.ts"
import { ThemeStorage } from "../../../theme/services/ThemeStorage.ts"

/** How often the clock ticks, so a key that expires while the page is open shows as expired. */
const CLOCK_INTERVAL = "30 seconds"

export const EmbedKeysPageModel = Schema.Struct({
  /** The plain secret of the key just created. It is shown once and gone after leaving the page. */
  maybeNewSecret: Schema.Option(Schema.String),
  action: Action,
  /** The time the clock last ticked, to tell active keys from expired ones. None until the first tick. */
  maybeNow: Schema.Option(Schema.Int)
})
export type EmbedKeysPageModel = typeof EmbedKeysPageModel.Type

export const EmbedKeysPageMessage = UiSchema.TaggedEnum({
  ClickedCreate: {},
  ClickedRevoke: { embedKeyId: EmbedKeyId },
  ClickedToggleTheme: {},
  TickedClock: { now: Schema.Int },
  SucceededCreateEmbedKey: { secret: Schema.String },
  FailedCreateEmbedKey: { failure: ActionFailure },
  SucceededRevokeEmbedKey: {},
  FailedRevokeEmbedKey: { failure: ActionFailure }
})
export type EmbedKeysPageMessage = typeof EmbedKeysPageMessage.Type

/** Creates an Embed Key. The server returns its plain secret only this once. */
export class CreateEmbedKey
  extends Command.Service<CreateEmbedKey>()("embed-keys/CreateEmbedKey", {
    args: {},
    success: EmbedKeysPageMessage,
    invalidates: () => [GetEmbedKeys]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return () =>
        client.facilitator.createEmbedKey().pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: ({ secret }) =>
              EmbedKeysPageMessage.SucceededCreateEmbedKey({ secret }),
            onFailure: (failure) =>
              EmbedKeysPageMessage.FailedCreateEmbedKey({ failure })
          })
        )
    })
  )
}

export class RevokeEmbedKey
  extends Command.Service<RevokeEmbedKey>()("embed-keys/RevokeEmbedKey", {
    args: { embedKeyId: EmbedKeyId },
    success: EmbedKeysPageMessage,
    invalidates: () => [GetEmbedKeys]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ embedKeyId }) =>
        client.facilitator.revokeEmbedKey({ params: { embedKeyId } }).pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: () => EmbedKeysPageMessage.SucceededRevokeEmbedKey(),
            onFailure: (failure) =>
              EmbedKeysPageMessage.FailedRevokeEmbedKey({ failure })
          }),
          annotated({ "workshop.embed_key.id": embedKeyId })
        )
    })
  )
}

/** Switches between light and dark. Nothing on the page depends on which is showing. */
export class ToggleTheme
  extends Command.Service<ToggleTheme>()("embed-keys/ToggleTheme", { args: {} })
{
  static readonly layer = this.toLayer(
    ThemeStorage.useSync((storage) => () => storage.toggle)
  )
}

const EmbedKeysPageDef = Html.component({
  name: "EmbedKeysPage",
  model: EmbedKeysPageModel,
  message: EmbedKeysPageMessage,
  queries: {
    embedKeys: { query: GetEmbedKeys, args: () => ({}) },
    presentations: { query: GetPresentations, args: () => ({}) }
  }
})

const failed = (failure: ActionFailure) =>
  ({ action: Action.Failed({ failure }) }) satisfies UiStruct.EvolveFields<
    EmbedKeysPageModel
  >

const keyRow = EmbedKeysPageDef.fragment((h, key: EmbedKey, { busy, now }: {
  readonly now: number
  readonly busy: boolean
}) => {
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
              status === "Active"
                ? "bg-brand/15 text-brand"
                : "bg-muted text-subtle-foreground"
            )
            .children(h.span.class("size-1.5 rounded-full bg-current"), status)
        ),
      h.td.class("py-3 pr-3 font-mono text-xs text-muted-foreground").children(
        `#${key.id}`
      ),
      h.td.class("py-3 pr-3 text-muted-foreground").children(
        formatTime(key.createdAt)
      ),
      h.td.class("py-3 pr-3 text-muted-foreground").children(
        formatTime(key.expiresAt)
      ),
      h.td.class("w-px py-3 pr-3 text-right whitespace-nowrap").children(
        status === "Active"
          ? ActionButton(h, {
            variant: "danger",
            size: "sm",
            disabled: busy,
            onPress: EmbedKeysPageMessage.ClickedRevoke({ embedKeyId: key.id })
          }).children("Revoke")
          : null
      )
    )
})

const keysTable = EmbedKeysPageDef.fragment((
  h,
  keys: ReadonlyArray<EmbedKey>,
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
                h.th.class("py-2.5 pr-3 text-left font-normal").attr(
                  "scope",
                  "col"
                ).children("Key"),
                h.th.class("py-2.5 pr-3 text-left font-normal").attr(
                  "scope",
                  "col"
                ).children("Created"),
                h.th.class("py-2.5 pr-3 text-left font-normal").attr(
                  "scope",
                  "col"
                ).children("Expires"),
                h.th
                  .class("py-2.5 pr-3")
                  .attr("scope", "col")
                  .children(h.span.class("sr-only").children("Actions"))
              )
          ),
          h.tbody.children(Array.map(keys, (key) => keyRow(h, key, context)))
        )
    )
)

/**
 * Embed Keys let a Slidev deck activate and close its Polls and show the
 * join QR code (ADR 0005). A Facilitator creates one here, pastes it once into the
 * presenting browser, and revokes it if it leaks. Keys expire after 24 hours.
 */
export const EmbedKeysPageNoDeps = EmbedKeysPageDef.make({
  init: () => ({
    maybeNewSecret: Option.none(),
    action: Action.Idle(),
    maybeNow: Option.none()
  }),
  update: {
    ClickedCreate: ($) =>
      $.evolve({ action: Action.Running(), maybeNewSecret: Option.none() }).run(
        CreateEmbedKey.make({})
      ),

    ClickedRevoke: ($, { embedKeyId }) =>
      $.evolve({ action: Action.Running() }).run(
        RevokeEmbedKey.make({ embedKeyId })
      ),

    ClickedToggleTheme: ($) => $.run(ToggleTheme.make({})),

    TickedClock: ($, { now }) => $.evolve({ maybeNow: Option.some(now) }),

    SucceededCreateEmbedKey: ($, { secret }) =>
      $.evolve({ action: Action.Idle(), maybeNewSecret: Option.some(secret) }),

    FailedCreateEmbedKey: ($, { failure }) => $.evolve(failed(failure)),

    SucceededRevokeEmbedKey: ($) => $.evolve({ action: Action.Idle() }),

    FailedRevokeEmbedKey: ($, { failure }) => $.evolve(failed(failure))
  },
  subscriptions: () => [
    Subscription.make(
      "clock",
      Stream.fromEffectSchedule(
        Clock.currentTimeMillis,
        Schedule.spaced(CLOCK_INTERVAL)
      ).pipe(
        Stream.map((now) => EmbedKeysPageMessage.TickedClock({ now }))
      )
    )
  ],
  view: (h, model) => {
    const busy = isRunning(model.action)

    const keys = matchLoadable(h.queries.embedKeys, {
      onLoading: () => h.p.class("text-subtle-foreground").children("Loading…"),
      onFailure: (message) =>
        h.p.class("text-destructive").attr("role", "alert").children(message),
      onValue: (value) =>
        Array.match(value, {
          onEmpty: () =>
            h.div
              .class(
                "rounded-lg border border-dashed border-border-strong px-6 py-10 text-center text-muted-foreground"
              )
              .children("No Embed Keys yet."),
          onNonEmpty: (keys) =>
            Option.match(model.maybeNow, {
              onNone: () =>
                h.p.class("text-subtle-foreground").children("Loading…"),
              onSome: (now) => keysTable(h, keys, { now, busy })
            })
        })
    })

    return AppShell(h, {
      section: "embedKeys",
      maybePresentations: AsyncResult.value(h.queries.presentations),
      maybeCurrentPresentationId: Option.none(),
      crumbs: ["Embed Keys"],
      onToggleTheme: EmbedKeysPageMessage.ClickedToggleTheme(),
      actions: [
        ActionButton(h, {
          variant: "primary",
          disabled: busy,
          onPress: EmbedKeysPageMessage.ClickedCreate()
        })
          .children(Icon(h, "plus").class("size-3.5"), "Create Embed Key")
      ],
      children: [
        StaleBanner(h, refreshFailure(h.queries.embedKeys)),
        h.main
          .class("hero-glow min-h-0 flex-1 overflow-auto px-7 pt-6 pb-10")
          .children(
            h.div
              .class("flex max-w-4xl flex-col gap-6")
              .children(
                h.div.children(
                  h.p.class("eyebrow mb-2").children("slidev"),
                  h.h1.class(
                    "text-[26px] leading-tight font-semibold tracking-tight"
                  ).children("Embed Keys"),
                  h.p
                    .class("mt-2 max-w-2xl text-muted-foreground")
                    .children(
                      "An Embed Key lets your Slidev deck make a Poll active when you reach its slide, and show the join QR code. Paste it once on the deck's setup slide, in the browser you present from. It expires after 24 hours."
                    )
                ),
                Action.is("Failed")(model.action)
                  ? h.div
                    .class(
                      "flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-muted-foreground"
                    )
                    .attr("role", "alert")
                    .children(
                      Icon(h, "alert").class("mt-0.5 text-destructive"),
                      actionFailureText(model.action.failure)
                    )
                  : null,
                Option.match(model.maybeNewSecret, {
                  onNone: () => null,
                  onSome: (secret) =>
                    h.div
                      .class(
                        "flex flex-col gap-2 rounded-lg border border-brand/40 bg-brand/10 p-4"
                      )
                      .children(
                        h.p.class("font-medium").children(
                          "Copy this key now. It won't be shown again."
                        ),
                        TextField(h, {
                          key: "newSecret",
                          label: "New Embed Key",
                          hiddenLabel: true,
                          value: secret,
                          element: h.input.class("font-mono")
                        })
                      )
                }),
                h.hr.class("hairline"),
                h.section
                  .class("flex flex-col gap-3")
                  .children(
                    h.h2.class("text-[15px] font-semibold tracking-tight")
                      .children("Keys"),
                    keys
                  )
              )
          )
      ]
    })
  }
})

export const EmbedKeysPage = EmbedKeysPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      GetEmbedKeys.layer,
      GetPresentations.layer,
      CreateEmbedKey.layer,
      RevokeEmbedKey.layer,
      ToggleTheme.layer.pipe(Layer.provide(ThemeStorage.layer))
    ).pipe(Layer.provide(ApiClient.layer))
  )
)

type EmbedKeyStatus = "Active" | "Expired" | "Revoked"

function embedKeyStatus(key: EmbedKey, now: number): EmbedKeyStatus {
  if (key.revokedAt !== null) {
    return "Revoked"
  }

  return now < key.expiresAt ? "Active" : "Expired"
}

function formatTime(millis: number): string {
  return new Date(millis).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  })
}
