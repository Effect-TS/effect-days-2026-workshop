import type { Html } from "effect/ui/html"
import { Field, Input, type InputElement } from "effect/ui/kit"

/**
 * A text input on the card pages, named by a visually hidden label: the
 * kit's `Field` and `Input`. The input sits in its container's layout on its
 * own, styled by the container (`.entry-form input`).
 */
export const CardTextField = <M, R = never>(
  h: Html.H<M>,
  options: {
    readonly key: string
    readonly label: string
    readonly value: string
    readonly onUpdate: (value: string) => M
    /** The caller's `h.input`, with its own attributes. */
    readonly element?: InputElement<M, R> | undefined
  }
) =>
  Field(h, {
    key: options.key,
    view: (field) =>
      field.root(h.div.class("contents")).children(
        field.label(h.label.class("visually-hidden")).children(options.label),
        Input(h, {
          element: field.control(options.element ?? h.input),
          props: { value: options.value },
          onUpdate: ({ value }) => options.onUpdate(value)
        }).attr("type", "text")
      )
  })
