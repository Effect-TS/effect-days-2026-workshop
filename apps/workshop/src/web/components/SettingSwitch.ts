import type { Html } from "effect/ui/html"
import { Switch } from "effect/ui/kit"

/** A setting that is on or off, named and explained beside its switch: the kit's `Switch`. */
export const SettingSwitch = <M>(
  h: Html.H<M>,
  options: {
    /** Names the label's id within the component. */
    readonly name: string
    readonly label: string
    readonly description: string
    readonly checked: boolean
    readonly disabled: boolean
    readonly onToggle: (checked: boolean) => M
  }
) => {
  const labelId = h.id(`${options.name}-label`)

  return h.div.class("flex items-start gap-3").children(
    h.div
      .class("flex-1")
      .children(
        h.p.class("font-medium").attr("id", labelId).children(options.label),
        h.p.class("text-xs text-subtle-foreground").children(
          options.description
        )
      ),
    Switch(h, {
      props: { checked: options.checked, disabled: options.disabled },
      onToggle: ({ checked }) => options.onToggle(checked),
      view: (parts) =>
        parts
          .root(
            h.button.class(
              "relative mt-0.5 h-[18px] w-8 shrink-0 cursor-pointer rounded-full bg-border-strong transition-colors disabled:opacity-45 data-checked:bg-brand"
            )
          )
          .attr("aria-labelledby", labelId)
          .children(
            parts.thumb(
              h.span.class(
                "absolute top-0.5 left-0.5 size-3.5 rounded-full bg-foreground transition-transform data-checked:translate-x-3.5 data-checked:bg-background"
              )
            )
          )
    })
  )
}
