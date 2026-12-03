import { Command, Component } from "effect/ui"
import { Effect } from "effect"

/** Puts the whole page in full screen, for projecting. Needs a key press or click just before. */
export const EnterFullScreen = Command.make("workshop/EnterFullScreen", { args: {} }, () =>
  Effect.promise(() => document.documentElement.requestFullscreen().catch(() => undefined)).pipe(
    Effect.as(Component.noop)
  )
)
