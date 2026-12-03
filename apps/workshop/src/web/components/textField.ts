import type { Html } from "effect/ui/html"
import { Field, Input, type InputElement } from "effect/ui/kit"
import { input, label } from "./styles.ts"

/**
 * A Facilitator page's labelled text input: the kit's `Field` and `Input`.
 * Without `onUpdate` the input is read-only. A hidden label still names the
 * input, and the input then sits in its container's layout on its own.
 */
export const textField = <M, R = never>(
  h: Html.H<M>,
  options: {
    readonly key: string
    readonly label: string
    readonly hiddenLabel?: boolean | undefined
    readonly value: string
    readonly onUpdate?: ((value: string) => M) | undefined
    /** The caller's `h.input`, with its own attributes and classes or a dialog's `initialFocus` part. */
    readonly element?: InputElement<M, R> | undefined
  }
) => {
  const { onUpdate } = options

  return Field(h, {
    key: options.key,
    view: (field) =>
      field.root(
        h.div.class(
          options.hiddenLabel === true ? "contents" : "flex flex-col gap-1.5"
        )
      ).children(
        field.label(
          h.label.class(options.hiddenLabel === true ? "sr-only" : label)
        ).children(options.label),
        Input(h, {
          element: field.control(options.element ?? h.input),
          props: { value: options.value },
          onUpdate: onUpdate === undefined
            ? undefined
            : ({ value }) => onUpdate(value)
        })
          .attr("type", "text")
          .attr("readonly", onUpdate === undefined ? "" : undefined)
          .class(input)
      )
  })
}
