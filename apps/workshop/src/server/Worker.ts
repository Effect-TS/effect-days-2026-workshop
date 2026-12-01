/**
 * The stateless Cloudflare Worker. It serves the built frontend from `dist/`
 * as static assets and forwards `/api/*` to the Workshop Durable Object.
 *
 * `alchemy dev` runs this same Worker and Durable Object locally in workerd,
 * with local SQLite storage for the object.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import WorkshopObject, { WORKSHOP_LOCATION_HINT, WORKSHOP_OBJECT_NAME } from "./WorkshopObject.ts"

export default class Worker extends Cloudflare.Worker<Worker>()(
  "Worker",
  {
    main: import.meta.url,
    domain: "workshop.effect.website",
    assets: { directory: "./dist", notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] }
  },
  Effect.gen(function* () {
    const workshops = yield* WorkshopObject
    return {
      fetch: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const workshop = workshops.getByName(WORKSHOP_OBJECT_NAME, { locationHint: WORKSHOP_LOCATION_HINT })
        return yield* workshop.fetch(request)
      })
    }
  })
) {}
