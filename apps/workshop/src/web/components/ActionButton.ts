import type { Html } from "effect/ui/html"
import { Button, type ButtonElement } from "effect/ui/kit"
import { button, type ButtonSize, type ButtonVariant } from "./Styles.ts"

/**
 * A Facilitator page's button: the kit's `Button` in one of the app's
 * variants and sizes. Chain the label, an `aria-label` or extra classes onto
 * the result.
 */
export const ActionButton = <M, R = never>(
  h: Html.H<M>,
  options: {
    readonly variant?: ButtonVariant | undefined
    readonly size?: ButtonSize | undefined
    readonly type?: "button" | "submit" | undefined
    readonly disabled?: boolean | undefined
    readonly onPress?: M | undefined
    /** The caller's `h.button`, to stack a kit part on it, such as a dialog's close button. */
    readonly element?: ButtonElement<M, R> | undefined
  } = {}
) =>
  Button(h, {
    element: options.element,
    props: { type: options.type, disabled: options.disabled },
    onPress: options.onPress
  }).class(button(options.variant, options.size))
