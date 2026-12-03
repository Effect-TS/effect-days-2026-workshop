import { Subscription } from "effect/ui"
import { HtmlSubscription } from "effect/ui/html"
import { PresentationId } from "@workshop/domain"
import { Stream } from "effect"
import * as LiveStream from "../LiveStream.ts"
import { Message, PresenterPageDef } from "./definition.ts"

export const subscriptions = PresenterPageDef.subscriptions(({ props }) => [
  Subscription.make("live", props.presentationId, (presentationId) =>
    LiveStream.presenterSnapshots(PresentationId.make(presentationId)).pipe(
      Stream.map((snapshot) => Message.ReceivedSnapshot({ snapshot }))
    )
  ),
  HtmlSubscription.shortcuts([
    { key: "ArrowRight", message: Message.PressedNext() },
    { key: "PageDown", message: Message.PressedNext() },
    { key: "ArrowLeft", message: Message.PressedPrevious() },
    { key: "PageUp", message: Message.PressedPrevious() },
    { key: "j", message: Message.PressedClose() },
    { key: "r", message: Message.PressedReveal() },
    { key: "f", message: Message.PressedFullScreen() }
  ])
])
