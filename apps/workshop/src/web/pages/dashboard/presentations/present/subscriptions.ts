import { HtmlSubscription } from "effect/ui/html"
import { PresenterPageDef, PresenterPageMessage } from "./definition.ts"

export const subscriptions = PresenterPageDef.subscriptions(() => [
  HtmlSubscription.shortcuts([
    { key: "ArrowRight", message: PresenterPageMessage.PressedNext() },
    { key: "PageDown", message: PresenterPageMessage.PressedNext() },
    { key: "ArrowLeft", message: PresenterPageMessage.PressedPrevious() },
    { key: "PageUp", message: PresenterPageMessage.PressedPrevious() },
    { key: "j", message: PresenterPageMessage.PressedClose() },
    { key: "r", message: PresenterPageMessage.PressedReveal() },
    { key: "f", message: PresenterPageMessage.PressedFullScreen() },
    { key: "t", message: PresenterPageMessage.PressedToggleTheme() }
  ])
])
