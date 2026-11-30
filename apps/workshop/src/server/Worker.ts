/**
 * The Cloudflare Worker. It serves the built frontend from `dist/` as static
 * assets, and sends `/api/*` to the HTTP API, backed by D1.
 *
 * `alchemy dev` runs this same Worker locally, in workerd with a local D1.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import * as Http from "alchemy/Http"
import { Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { ApiLayer } from "./ApiLayer.ts"

export const Database = Cloudflare.D1.Database("Database", { migrations: "./migrations" })

export default class Worker extends Cloudflare.Worker<Worker>()(
  "Worker",
  {
    main: import.meta.url,
    domain: "workshop.effect.website",
    assets: { directory: "./dist", notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] }
  },
  Effect.gen(function* () {
    const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
    const fetch = yield* HttpRouter.toHttpEffect(
      ApiLayer.pipe(Layer.provide(SQL.D1Layer(d1)), Layer.provide(Http.Platform))
    )
    return { fetch }
  }).pipe(Effect.provide(Cloudflare.D1.QueryDatabaseBinding))
) {}
