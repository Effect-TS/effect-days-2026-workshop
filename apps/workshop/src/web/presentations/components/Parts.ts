import { Icon } from "#components/Icon"
import { badge } from "#components/Styles"
import { kindLabel, statusLabel } from "#domain/Presentations"
import type { PollKind, PollStatus } from "@workshop/domain"
import type { Html } from "effect/ui/html"

const pillBase =
  "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-sm px-2 font-mono text-[11px]"

/** A Poll's status: emerald while Active, dashed while a Draft, muted once Closed. */
export const StatusPill = <M>(h: Html.H<M>, status: PollStatus) =>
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

export const KindBadge = <M>(h: Html.H<M>, kind: PollKind) =>
  h.span
    .class(
      badge,
      kind === "wordCloud" && "border-word-cloud/40 text-word-cloud"
    )
    .children(
      Icon(h, kind === "wordCloud" ? "cloud" : "list").class("size-3.5"),
      kindLabel(kind)
    )

/** A `// label` section heading in effect.website's style, with optional trailing content. */
export const SectionHeading = <M>(h: Html.H<M>, text: string) =>
  h.div.class("mb-3 flex items-center justify-between gap-2").children(
    h.h3.class("eyebrow font-normal").children(text)
  )
