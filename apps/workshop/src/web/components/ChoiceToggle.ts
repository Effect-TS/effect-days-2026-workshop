import type { Html } from "effect/ui/html"
import { Toggle } from "effect/ui/kit"

/**
 * One of a Poll's options on the Participant View: the kit's `Toggle`,
 * pressed while it's the Participant's answer. Pressing it sends `onPress`
 * either way, so pressing the answer again sends it again.
 */
export const ChoiceToggle = <M>(
  h: Html.H<M>,
  options: { readonly pressed: boolean; readonly onPress: M }
) =>
  Toggle(h, {
    props: { pressed: options.pressed },
    onToggle: () => options.onPress
  }).class("answer-option")
