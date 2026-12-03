import { Array, Option } from "effect"
import type { Html } from "effect/ui/html"
import { ToggleGroup } from "effect/ui/kit"
import { Icon, type IconName } from "./Icon.ts"

/** One choice of a {@link SegmentedControl}. */
export interface Segment<V extends string> {
  readonly value: V
  readonly text: string
  readonly icon?: IconName | undefined
}

/**
 * A row of choices with exactly one picked, such as a Poll's kind: the kit's
 * `ToggleGroup`, so the arrow keys move between the choices. Pressing the
 * picked choice again keeps it picked.
 */
export const SegmentedControl = <M, V extends string>(
  h: Html.H<M>,
  options: {
    readonly key: string
    readonly label: string
    readonly segments: ReadonlyArray<Segment<V>>
    readonly value: V
    readonly onPick: (value: V) => M
    readonly size: "sm" | "md"
    /** Extra classes for the row, such as its margin. */
    readonly className?: string | undefined
  }
) =>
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
        Option.map((segment) => options.onPick(segment.value)),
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
                segment.icon === undefined
                  ? null
                  : Icon(h, segment.icon).class("size-3.5"),
                segment.text
              ))
        )
  })
