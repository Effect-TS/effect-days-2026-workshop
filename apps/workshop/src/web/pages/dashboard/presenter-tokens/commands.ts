import { ActionFailure } from "#domain"
import { GetPresenterTokens } from "#queries"
import { annotated, ApiClient, failingWithActionFailure } from "#services"
import { PresenterTokenId } from "@workshop/domain"
import { Effect } from "effect"
import { Command } from "effect/ui"
import { PresenterTokensPageMessage } from "./definition.ts"

export class CreatePresenterToken
  extends Command.Service<CreatePresenterToken>()(
    "presenter-tokens/CreatePresenterToken",
    {
      args: {},
      success: PresenterTokensPageMessage,
      invalidates: () => [GetPresenterTokens]
    }
  )
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return () =>
        client.facilitator
          .createPresenterToken()
          .pipe(
            failingWithActionFailure,
            Effect.match({
              onSuccess: ({ secret }) =>
                PresenterTokensPageMessage.SucceededCreatePresenterToken({
                  secret
                }),
              onFailure: (failure) =>
                PresenterTokensPageMessage.FailedCreatePresenterToken({
                  failure
                })
            })
          )
    })
  )
}

export class RevokePresenterToken
  extends Command.Service<RevokePresenterToken>()(
    "presenter-tokens/RevokePresenterToken",
    {
      args: { presenterTokenId: PresenterTokenId },
      error: ActionFailure,
      invalidates: () => [GetPresenterTokens]
    }
  )
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ presenterTokenId }) =>
        client.facilitator
          .revokePresenterToken({ params: { presenterTokenId } })
          .pipe(
            failingWithActionFailure,
            annotated({ "workshop.presenter_token.id": presenterTokenId })
          )
    })
  )
}
