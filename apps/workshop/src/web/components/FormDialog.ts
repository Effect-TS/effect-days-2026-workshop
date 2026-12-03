import type { Component, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { AlertDialog, Dialog, Form } from "effect/ui/kit"
import { ActionButton } from "./ActionButton.ts"

/** What a {@link FormDialog}'s body gets: the dialog's parts, such as `initialFocus` and `description`. */
export type DialogParts = Component.Headless.Parts<typeof Dialog>

/**
 * A Facilitator page's modal dialog around a form, open while it's drawn:
 * the kit's `Dialog` (or `AlertDialog` to confirm a destructive action) and
 * `Form`. The caller owns whether it's open, so Escape and Cancel only ask it
 * to close with `onClose`, and a press outside asks nothing. Enter submits
 * the form, and its submit button is disabled while `busy`.
 */
export const FormDialog = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  options: {
    readonly key: string
    /** An alert dialog asks to confirm a destructive action. */
    readonly role: "dialog" | "alert"
    readonly title: string
    readonly submit: string
    readonly variant: "primary" | "danger"
    /** Focuses the submit button when the dialog opens, instead of the first control. */
    readonly focusSubmit?: boolean | undefined
    readonly busy: boolean
    readonly onSubmit: M
    readonly onClose: M
    /** What goes between the title and the buttons. */
    readonly body: (dialog: DialogParts) => C
  }
) => {
  // The portal sits in the top layer, so its parent takes no room.
  const view = (dialog: DialogParts) =>
    h.div.class("contents").children(
      dialog.portal(h.div)?.children(
        dialog.backdrop(
          h.div.class("fixed inset-0 bg-black/55 backdrop-blur-[2px]")
        ),
        dialog.viewport(
          h.div.class("fixed inset-0 grid place-items-center overflow-auto p-4")
        ).children(
          dialog
            .popup(
              h.div.class(
                "w-[min(440px,calc(100vw-32px))] rounded-xl border border-border bg-card font-sans text-[13px] text-foreground shadow-2xl"
              )
            )
            .children(
              Form(h, {
                onEmit: () => options.onSubmit,
                view: (form) =>
                  form.root(h.form.class("flex flex-col gap-4 p-5")).children(
                    dialog.title(
                      h.h2.class("text-base font-semibold tracking-tight")
                    ).children(options.title),
                    options.body(dialog),
                    h.div.class("mt-1 flex justify-end gap-2").children(
                      ActionButton(h, {
                        element: dialog.close(h.button),
                        variant: "ghost"
                      }).children("Cancel"),
                      ActionButton(h, {
                        element: options.focusSubmit === true
                          ? dialog.initialFocus(h.button)
                          : h.button,
                        type: "submit",
                        variant: options.variant,
                        disabled: options.busy
                      }).children(options.submit)
                    )
                  )
              })
            )
        )
      )
    )

  const onEmit = {
    RequestedOpen: () => undefined,
    RequestedClose: () => options.onClose,
    Settled: () => undefined
  }

  return options.role === "alert"
    ? AlertDialog(h, { key: options.key, props: { open: true }, onEmit, view })
    : Dialog(h, {
      key: options.key,
      props: { open: true, disablePointerDismissal: true },
      onEmit,
      view
    })
}
