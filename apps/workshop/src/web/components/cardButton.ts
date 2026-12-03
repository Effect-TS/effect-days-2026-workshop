import type { Html } from "effect/ui/html"
import { Button } from "effect/ui/kit"

/** A button on the card pages (Participant View, results page): the kit's `Button`, solid or outlined. */
export const cardButton = <M>(
  h: Html.H<M>,
  options: {
    readonly variant: "primary" | "secondary"
    readonly type?: "button" | "submit" | undefined
    readonly disabled?: boolean | undefined
    readonly onPress?: M | undefined
  }
) =>
  Button(h, {
    props: { type: options.type, disabled: options.disabled },
    onPress: options.onPress
  })
    .class("button", options.variant === "secondary" && "secondary")
