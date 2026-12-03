import type { Html } from "effect/ui/html"
import { Button, type ButtonElement } from "effect/ui/kit"
import { button, type ButtonSize, type ButtonVariant } from "./styles.ts"

export const actionButton = <M, R = never>(
  h: Html.H<M>,
  options: {
    readonly variant?: ButtonVariant | undefined
    readonly size?: ButtonSize | undefined
    readonly type?: "button" | "submit" | undefined
    readonly disabled?: boolean | undefined
    readonly onPress?: M | undefined
    readonly element?: ButtonElement<M, R> | undefined
  } = {}
) =>
  Button(h, {
    element: options.element,
    props: { type: options.type, disabled: options.disabled },
    onPress: options.onPress
  }).class(button(options.variant, options.size))
