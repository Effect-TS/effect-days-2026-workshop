import { actionButton, icon, type IconName, textField } from "#components"
import {
  type ActionFailure,
  actionFailureText,
  Confirmation,
  liveCount,
  type LiveSnapshots,
  liveStatus
} from "#domain"
import { AppRoute } from "#routes"
import type { Presentation, PresenterSnapshot } from "@workshop/domain"
import { Array, Option } from "effect"
import { Mount, type View } from "effect/ui"
import { Dismissal, Form } from "effect/ui/kit"
import {
  DashboardPageDef,
  DashboardPageMessage,
  type DashboardPageModel
} from "./definition.ts"

/** The Presentation's title, with a button to rename it in place. */
const titleHeading = DashboardPageDef.fragment((
  h,
  presentation: Presentation
) =>
  h.h1.class(
    "group flex items-center gap-1.5 text-[26px] leading-tight font-semibold tracking-tight"
  ).children(
    h.span.class("min-w-0 truncate").children(presentation.title),
    actionButton(h, {
      variant: "ghost",
      size: "icon",
      onPress: DashboardPageMessage.ClickedRename({
        presentationId: presentation.id,
        title: presentation.title
      })
    })
      .class("opacity-0 group-hover:opacity-100 focus-visible:opacity-100")
      .attr("title", "Rename")
      .attr("aria-label", "Rename Presentation")
      .children(icon(h, "pencil").class("size-3.5"))
  )
)

/** Renaming the Presentation. Escape anywhere asks to stop renaming, as Cancel does. */
const renameForm = DashboardPageDef.fragment((
  h,
  { busy, renameTitle }: {
    readonly renameTitle: string
    readonly busy: boolean
  }
) =>
  Form(h, {
    onEmit: () => DashboardPageMessage.SubmittedRenameForm(),
    view: (form) =>
      form
        .root(
          h.form
            .class("flex max-w-xl items-center gap-2")
            .onMount(
              Dismissal.TrackDismissal({ reasons: ["escape-key"] }).pipe(
                Mount.map(() => DashboardPageMessage.RequestedCloseRename())
              )
            )
        )
        .children(
          textField(h, {
            key: "renameTitle",
            label: "Title",
            hiddenLabel: true,
            value: renameTitle,
            onUpdate: (title) =>
              DashboardPageMessage.UpdatedRenameTitle({ title }),
            element: h.input.class("h-9 text-lg font-semibold").attr(
              "autofocus",
              ""
            )
          }),
          actionButton(h, {
            variant: "primary",
            type: "submit",
            disabled: busy
          }).children("Save"),
          actionButton(h, {
            variant: "ghost",
            onPress: DashboardPageMessage.RequestedCloseRename()
          }).children("Cancel")
        )
  })
)

/** One of the numbers at a glance. */
const stat = DashboardPageDef.fragment((
  h,
  { highlight = false, iconName, label, sub, value }: {
    readonly iconName: IconName
    readonly label: string
    readonly value: View.Input<DashboardPageMessage>
    readonly sub: View.Input<DashboardPageMessage>
    readonly highlight?: boolean
  }
) =>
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
          icon(h, iconName).class(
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
)

/** Why the last action failed, until it's dismissed. */
const failureAlert = DashboardPageDef.fragment((h, failure: ActionFailure) =>
  h.div
    .class(
      "mb-5 flex items-start gap-2.5 rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2.5"
    )
    .attr("role", "alert")
    .children(
      icon(h, "alert").class("mt-0.5 text-destructive"),
      h.p.class("flex-1 text-muted-foreground").children(
        actionFailureText(failure)
      ),
      actionButton(h, {
        variant: "ghost",
        size: "iconSm",
        onPress: DashboardPageMessage.ClickedDismissError()
      })
        .attr("aria-label", "Dismiss")
        .children(icon(h, "x").class("size-3.5"))
    )
)

/** The Join Code, with a button to change it, once the Presenter snapshot has loaded. */
const joinCode = DashboardPageDef.fragment((
  h,
  { busy, maybePresenter }: {
    readonly maybePresenter: Option.Option<PresenterSnapshot>
    readonly busy: boolean
  }
) =>
  Option.match(maybePresenter, {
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
        actionButton(h, {
          variant: "ghost",
          size: "iconSm",
          disabled: busy,
          onPress: DashboardPageMessage.ClickedChangeJoinCode({
            joinCode: presenter.joinCode
          })
        })
          .class(
            "shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          )
          .attr("title", "Change the Join Code")
          .attr("aria-label", "Change the Join Code")
          .children(icon(h, "pencil").class("size-3.5"))
      )
  })
)

/** The Presentation's title (renamed in place), whether a Poll is live, and Delete. */
const headline = DashboardPageDef.fragment((
  h,
  { busy, live, maybeRenameTitle, presentation }: {
    readonly presentation: Presentation
    readonly maybeRenameTitle: Option.Option<string>
    /** True while one of its Polls is active. */
    readonly live: boolean
    readonly busy: boolean
  }
) =>
  h.div.class("flex flex-wrap items-end gap-4 pb-5").children(
    h.div
      .class("min-w-0 flex-1")
      .children(
        h.p
          .class(
            "mb-2 flex items-center gap-2.5 font-mono text-xs text-subtle-foreground"
          )
          .children(
            live
              ? h.span
                .class("inline-flex items-center gap-1.5 text-brand")
                .children(h.span.class("live-dot"), "live")
              : h.span.children("// no poll live"),
            h.span.children(
              `// ${presentation.polls.length} ${
                presentation.polls.length === 1 ? "poll" : "polls"
              }`
            )
          ),
        Option.match(maybeRenameTitle, {
          onNone: () => titleHeading(h, presentation),
          onSome: (renameTitle) => renameForm(h, { renameTitle, busy })
        })
      ),
    h.div.class("flex items-center gap-2").children(
      actionButton(h, {
        variant: "danger",
        disabled: busy,
        onPress: DashboardPageMessage.ClickedDestructive({
          confirmation: Confirmation.DeletePresentation({
            presentationId: presentation.id,
            title: presentation.title
          })
        })
      }).children(icon(h, "trash").class("size-3.5"), "Delete")
    )
  )
)

/** The Presentation's numbers at a glance: its Polls, the Active one, Responses and the Join Code. */
const stats = DashboardPageDef.fragment((
  h,
  { busy, live, presentation }: {
    readonly presentation: Presentation
    readonly live: LiveSnapshots
    readonly busy: boolean
  }
) => {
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

  return h.div.class(
    "mt-5 mb-7 grid grid-cols-2 rounded-lg border border-border bg-card/40 sm:grid-cols-4"
  ).children(
    stat(h, {
      iconName: "list",
      label: "Polls",
      value: h.span
        .class("font-mono text-2xl font-medium tracking-tight")
        .children(String(presentation.polls.length)),
      sub: `${countOf("active")} active · ${countOf("closed")} closed · ${
        countOf("draft")
      } draft`
    }),
    stat(h, {
      iconName: "radio",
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
    stat(h, {
      iconName: "message",
      label: "Responses",
      value: h.span.class("font-mono text-2xl font-medium tracking-tight")
        .children(String(totalResponses)),
      sub: "across every Poll"
    }),
    stat(h, {
      iconName: "qr",
      label: "Join Code",
      value: joinCode(h, { maybePresenter: live.maybePresenter, busy }),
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
})

/** The Presentation's title (renamed in place), its actions and its numbers at a glance. */
export const overview = DashboardPageDef.fragment((
  h,
  { busy, live, model, presentation }: {
    readonly presentation: Presentation
    readonly live: LiveSnapshots
    readonly model: DashboardPageModel
    /** True while an action runs: the controls are disabled. */
    readonly busy: boolean
  }
) => {
  const maybeRenameTitle = model.maybeRenaming.pipe(
    Option.filter((renaming) => renaming.presentationId === presentation.id),
    Option.map((renaming) => renaming.title)
  )
  const anyLive = Array.some(
    presentation.polls,
    (poll) => liveStatus(poll, live.maybePresenter) === "active"
  )

  return h.div.class("flex flex-col").children(
    Option.isSome(model.maybeFailure) &&
      failureAlert(h, model.maybeFailure.value),
    headline(h, { presentation, maybeRenameTitle, live: anyLive, busy }),
    h.hr.class("hairline"),
    stats(h, { presentation, live, busy })
  )
})
