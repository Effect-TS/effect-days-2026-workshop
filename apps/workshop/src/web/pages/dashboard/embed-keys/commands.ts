import { ActionFailure } from "#domain"
import { GetEmbedKeys } from "#queries"
import { annotated, ApiClient, failingWithActionFailure } from "#services"
import { EmbedKeyId } from "@workshop/domain"
import { Effect } from "effect"
import { Command } from "effect/ui"
import { EmbedKeysPageMessage } from "./definition.ts"

/** Creates an Embed Key. The server returns its plain secret only this once. */
export class CreateEmbedKey
  extends Command.Service<CreateEmbedKey>()("embed-keys/CreateEmbedKey", {
    args: {},
    success: EmbedKeysPageMessage,
    invalidates: () => [GetEmbedKeys]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return () =>
        client.facilitator.createEmbedKey().pipe(
          failingWithActionFailure,
          Effect.match({
            onSuccess: ({ secret }) =>
              EmbedKeysPageMessage.SucceededCreateEmbedKey({ secret }),
            onFailure: (failure) =>
              EmbedKeysPageMessage.FailedCreateEmbedKey({ failure })
          })
        )
    })
  )
}

/** Revokes an Embed Key. A success needs nothing more: the key list refetches. */
export class RevokeEmbedKey
  extends Command.Service<RevokeEmbedKey>()("embed-keys/RevokeEmbedKey", {
    args: { embedKeyId: EmbedKeyId },
    error: ActionFailure,
    invalidates: () => [GetEmbedKeys]
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { client } = yield* ApiClient

      return ({ embedKeyId }) =>
        client.facilitator.revokeEmbedKey({ params: { embedKeyId } }).pipe(
          failingWithActionFailure,
          annotated({ "workshop.embed_key.id": embedKeyId })
        )
    })
  )
}
