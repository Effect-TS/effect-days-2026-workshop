import { badge, icon } from "#components"
import { kindLabel, statusLabel } from "#domain"
import type { PollKind, PollStatus } from "@workshop/domain"
import { DashboardPageDef } from "./definition.ts"

const pillBase =
  "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-sm px-2 font-mono text-[11px]"

/** A Poll's status: emerald while Active, dashed while a Draft, muted once Closed. */
export const statusPill = DashboardPageDef.fragment((h, status: PollStatus) =>
  h.span
    .class(
      pillBase,
      status === "active" && "bg-brand/15 text-brand",
      status === "draft" &&
        "border border-dashed border-border-strong text-muted-foreground",
      status === "closed" && "bg-muted text-subtle-foreground"
    )
    .children(
      h.span.class(
        "size-1.5 rounded-full",
        status === "draft"
          ? "ring-[1.5px] ring-current ring-inset"
          : "bg-current"
      ),
      statusLabel(status)
    )
)

export const kindBadge = DashboardPageDef.fragment((h, kind: PollKind) =>
  h.span
    .class(
      badge,
      kind === "wordCloud" && "border-word-cloud/40 text-word-cloud"
    )
    .children(
      icon(h, kind === "wordCloud" ? "cloud" : "list").class("size-3.5"),
      kindLabel(kind)
    )
)
