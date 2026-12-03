import { ActionButton } from "#components/ActionButton"
import { Icon, type IconName } from "#components/Icon"
import { TextField } from "#components/TextField"
import { type ActionFailure, actionFailureText } from "#domain/Action"
import {
  Confirmation,
  liveCount,
  type LiveSnapshots,
  liveStatus
} from "#domain/Presentations"
import type { Presentation } from "@workshop/domain"
import { Array, Option } from "effect"
import { Mount, type View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Dismissal, Form } from "effect/ui/kit"
import { AppRoute } from "../../routes.ts"

/** The Presentation's title (renamed in place), its actions and its numbers at a glance. */
export const Overview = <M>(
  h: Html.H<M>,
  options: {
    readonly presentation: Presentation
    readonly live: LiveSnapshots
    /** The title being typed while this Presentation is renamed. */
    readonly maybeRenameTitle: Option.Option<string>
    /** True while an action runs: the controls are disabled. */
    readonly busy: boolean
    readonly maybeFailure: Option.Option<ActionFailure>
    readonly onRename: M
    readonly onRenameTitle: (title: string) => M
    readonly onSubmitRename: M
    readonly onCancelRename: M
    readonly onDismissFailure: M
    readonly onConfirm: (confirmation: Confirmation) => M
    readonly onChangeJoinCode: (joinCode: string) => M
  }
) => {
  const { busy, live, presentation } = options
  const statuses = Array.map(
    presentation.polls,
    (poll) => liveStatus(poll, live.maybePresenter)
  )
  const maybeActiveIndex = Array.findFirstIndex(
    statuses,
    (status) => status === "active"
  )
  const maybeActive = Option.flatMap(
    maybeActiveIndex,
    (index) => Array.get(presentation.polls, index)
  )
  const totalResponses = Array.reduce(
    presentation.polls,
    0,
    (sum, poll) => sum + liveCount(poll, live)
  )
  const countOf = (status: string) =>
    Array.filter(statuses, (each) => each === status).length

  const title = Option.match(options.maybeRenameTitle, {
    onNone: () =>
      h.h1.class(
        "group flex items-center gap-1.5 text-[26px] leading-tight font-semibold tracking-tight"
      ).children(
        h.span.class("min-w-0 truncate").children(presentation.title),
        ActionButton(h, {
          variant: "ghost",
          size: "icon",
          onPress: options.onRename
        })
          .class("opacity-0 group-hover:opacity-100 focus-visible:opacity-100")
          .attr("title", "Rename")
          .attr("aria-label", "Rename Presentation")
          .children(Icon(h, "pencil").class("size-3.5"))
      ),
    // Escape anywhere asks to stop renaming, as Cancel does.
    onSome: (renameTitle) =>
      Form(h, {
        onEmit: () => options.onSubmitRename,
        view: (form) =>
          form
            .root(
              h.form
                .class("flex max-w-xl items-center gap-2")
                .onMount(
                  Dismissal.TrackDismissal({ reasons: ["escape-key"] }).pipe(
                    Mount.map(() => options.onCancelRename)
                  )
                )
            )
            .children(
              TextField(h, {
                key: "renameTitle",
                label: "Title",
                hiddenLabel: true,
                value: renameTitle,
                onUpdate: options.onRenameTitle,
                element: h.input.class("h-9 text-lg font-semibold").attr(
                  "autofocus",
                  ""
                )
              }),
              ActionButton(h, {
                variant: "primary",
                type: "submit",
                disabled: busy
              }).children("Save"),
              ActionButton(h, {
                variant: "ghost",
                onPress: options.onCancelRename
              }).children("Cancel")
            )
      })
  })

  const stat = ({ highlight = false, icon, label, sub, value }: {
    readonly icon: IconName
    readonly label: string
    readonly value: View.Input<M>
    readonly sub: View.Input<M>
    readonly highlight?: boolean
  }) =>
    h.div
      .class(
        "min-w-0 px-4 py-3.5 [&+&]:border-l [&+&]:border-border max-sm:[&:nth-child(3)]:border-l-0 max-sm:[&:nth-child(n+3)]:border-t"
      )
      .children(
        h.div
          .class(
            "flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          )
          .children(
            Icon(h, icon).class(
              "size-3.5",
              highlight ? "text-brand" : "text-subtle-foreground"
            ),
            label
          ),
        h.div.class("mt-2").children(value),
        h.div.class("mt-0.5 truncate text-xs text-subtle-foreground").children(
          sub
        )
      )

  const failureAlert = (failure: ActionFailure) =>
    h.div
      .class(
        "mb-5 flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5"
      )
      .attr("role", "alert")
      .children(
        Icon(h, "alert").class("mt-0.5 text-destructive"),
        h.p.class("flex-1 text-muted-foreground").children(
          actionFailureText(failure)
        ),
        ActionButton(h, {
          variant: "ghost",
          size: "iconSm",
          onPress: options.onDismissFailure
        })
          .attr("aria-label", "Dismiss")
          .children(Icon(h, "x").class("size-3.5"))
      )

  const joinCode = Option.match(live.maybePresenter, {
    onNone: () =>
      h.span.class("font-mono text-2xl text-subtle-foreground").children("…"),
    onSome: (presenter) =>
      h.div.class("group flex min-w-0 items-center gap-1").children(
        h.span
          .class(
            "min-w-0 truncate font-mono text-lg leading-8 font-medium tracking-[0.04em] text-brand"
          )
          .attr("title", presenter.joinCode)
          .children(presenter.joinCode),
        ActionButton(h, {
          variant: "ghost",
          size: "iconSm",
          disabled: busy,
          onPress: options.onChangeJoinCode(presenter.joinCode)
        })
          .class(
            "shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          )
          .attr("title", "Change the Join Code")
          .attr("aria-label", "Change the Join Code")
          .children(Icon(h, "pencil").class("size-3.5"))
      )
  })

  return h.div.class("flex flex-col").children(
    Option.match(options.maybeFailure, {
      onNone: () => null,
      onSome: failureAlert
    }),
    h.div.class("flex flex-wrap items-end gap-4 pb-5").children(
      h.div
        .class("min-w-0 flex-1")
        .children(
          h.p
            .class(
              "mb-2 flex items-center gap-2.5 font-mono text-xs text-subtle-foreground"
            )
            .children(
              Option.isNone(maybeActive)
                ? h.span.children("// no poll live")
                : h.span
                  .class("inline-flex items-center gap-1.5 text-brand")
                  .children(h.span.class("live-dot"), "live"),
              h.span.children(
                `// ${presentation.polls.length} ${
                  presentation.polls.length === 1 ? "poll" : "polls"
                }`
              )
            ),
          title
        ),
      h.div.class("flex items-center gap-2").children(
        ActionButton(h, {
          variant: "danger",
          disabled: busy,
          onPress: options.onConfirm(
            Confirmation.DeletePresentation({
              presentationId: presentation.id,
              title: presentation.title
            })
          )
        }).children(Icon(h, "trash").class("size-3.5"), "Delete")
      )
    ),
    h.hr.class("hairline"),
    h.div.class(
      "mt-5 mb-7 grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:grid-cols-4"
    ).children(
      stat({
        icon: "list",
        label: "Polls",
        value: h.span
          .class("font-mono text-2xl font-medium tracking-tight")
          .children(String(presentation.polls.length)),
        sub: `${countOf("active")} active · ${countOf("closed")} closed · ${
          countOf("draft")
        } draft`
      }),
      stat({
        icon: "radio",
        label: "Active Poll",
        value: Option.match(maybeActive, {
          onNone: () =>
            h.span.class("block text-sm font-medium text-subtle-foreground")
              .children("None"),
          onSome: (active) =>
            h.span
              .class("block truncate text-sm font-medium")
              .attr("title", active.question)
              .children(
                h.span
                  .class("font-mono text-brand")
                  .children(
                    `#${Option.getOrElse(maybeActiveIndex, () => 0) + 1}`
                  ),
                ` · ${active.question}`
              )
        }),
        sub: Option.match(maybeActive, {
          onNone: () => "Activate a Poll to start",
          onSome: (active) => `${liveCount(active, live)} responses so far`
        }),
        highlight: Option.isSome(maybeActive)
      }),
      stat({
        icon: "message",
        label: "Responses",
        value: h.span.class("font-mono text-2xl font-medium tracking-tight")
          .children(String(totalResponses)),
        sub: "across every Poll"
      }),
      stat({
        icon: "qr",
        label: "Join Code",
        value: joinCode,
        sub: h.a
          .class("hover:text-foreground hover:underline")
          .attr(
            "href",
            AppRoute.Present.href({
              params: { presentationId: presentation.id }
            })
          )
          .children("Show on the Presenter View")
      })
    )
  )
}
