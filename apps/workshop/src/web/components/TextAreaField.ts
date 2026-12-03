import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Field } from "effect/ui/kit"
import { input, label } from "./Styles.ts"

/**
 * A Facilitator page's labelled multi-line input: the kit's `Field` around a
 * `<textarea>`, with an optional note under it that the textarea points at.
 * A disabled field keeps showing its value.
 */
export const TextAreaField = <M, D extends View.Children<M> = []>(
  h: Html.H<M>,
  options: {
    readonly key: string
    readonly label: string
    readonly value: string
    readonly rows: number
    readonly disabled: boolean
    readonly onUpdate: (value: string) => M
    readonly description?: D | undefined
    /** Extra classes for the textarea, such as `font-mono`. */
    readonly className?: string | undefined
  }
) =>
  Field(h, {
    key: options.key,
    props: {
      disabled: options.disabled,
      described: options.description !== undefined
    },
    view: (field) =>
      field.root(h.div.class("flex flex-col gap-1.5")).children(
        field.label(h.label.class(label)).children(options.label),
        field.control(h.textarea)
          .class(input, options.className)
          .attr("rows", String(options.rows))
          .value(options.value)
          .on("input", ({ value }) => options.onUpdate(value)),
        options.description === undefined
          ? null
          : field.description(
            h.p.class(
              "flex items-center gap-1.5 text-xs text-subtle-foreground"
            )
          ).children(
            options.description
          )
      )
  })
