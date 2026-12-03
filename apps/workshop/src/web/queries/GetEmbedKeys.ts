import { LoadError, toLoadError } from "#domain/LoadErrors"
import { EmbedKey } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { makeQueryClient } from "../api/ApiClient.ts"

/** Every Embed Key, newest first. The secrets are never listed. */
export class GetEmbedKeys extends Query.Service<GetEmbedKeys>()("workshop/GetEmbedKeys", {
  args: {},
  success: Schema.Array(EmbedKey),
  error: LoadError,
  staleTime: "10 seconds"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const client = yield* makeQueryClient

      return () => client.facilitator.listEmbedKeys().pipe(Effect.mapError(toLoadError("the Embed Keys")))
    })
  )
}
