import { icon, type IconName } from "#components"
import { Array, Option } from "effect"
import { ToggleGroup } from "effect/ui/kit"
import { DashboardPageDef, type DashboardPageMessage } from "./definition.ts"

/** One choice of a {@link segmentedControl}, and what picking it sends. */
export interface Segment {
  readonly value: string
  readonly text: string
  readonly icon?: IconName | undefined
  readonly onPick: DashboardPageMessage
}

/**
 * A row of choices with exactly one picked, such as a Poll's kind: the kit's
 * `ToggleGroup`, so the arrow keys move between the choices. Pressing the
 * picked choice again keeps it picked.
 */
export const segmentedControl = DashboardPageDef.fragment((h, options: {
  readonly key: string
  readonly label: string
  readonly segments: ReadonlyArray<Segment>
  readonly value: string
  readonly size: "sm" | "md"
  /** Extra classes for the row, such as its margin. */
  readonly className?: string | undefined
}) =>
  ToggleGroup(h, {
    key: options.key,
    props: {
      value: [options.value],
      items: Array.map(options.segments, ({ value }) => ({ value }))
    },
    onEmit: ({ value }) =>
      Array.head(value).pipe(
        Option.flatMap((picked) =>
          Array.findFirst(
            options.segments,
            (segment) => segment.value === picked
          )
        ),
        Option.map((segment) => segment.onPick),
        Option.getOrUndefined
      ),
    view: (group) =>
      group
        .root(
          h.div.class(
            "inline-flex rounded-md border border-border p-0.5",
            options.className
          )
        )
        .attr("aria-label", options.label)
        .children(
          Array.map(options.segments, (segment) =>
            group
              .item({
                element: h.button.class(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-pressed:bg-muted data-pressed:text-foreground",
                  options.size === "sm" ? "py-0.5" : "py-1"
                ),
                value: segment.value
              })
              .children(
                segment.icon !== undefined &&
                  icon(h, segment.icon).class("size-3.5"),
                segment.text
              ))
        )
  })
)
