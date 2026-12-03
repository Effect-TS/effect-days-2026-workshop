import { LoadError, toLoadError } from "#domain/LoadErrors"
import { EmbedKey } from "@workshop/domain"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { ApiClient } from "../api/services/ApiClient.ts"

/** Every Embed Key, newest first. The secrets are never listed. */
export class GetEmbedKeys
  extends Query.Service<GetEmbedKeys>()("workshop/GetEmbedKeys", {
    args: {},
    success: Schema.Array(EmbedKey),
    error: LoadError,
    staleTime: "10 seconds"
  })
{
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const { queryClient } = yield* ApiClient

      return () =>
        queryClient.facilitator.listEmbedKeys().pipe(
          Effect.mapError(toLoadError("the Embed Keys"))
        )
    })
  )
}
