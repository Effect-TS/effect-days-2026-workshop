/**
 * The stateless Cloudflare Worker. It serves the built frontend from `dist/`
 * as static assets and forwards `/api/*` to the Workshop Durable Object.
 *
 * Deployed, Cloudflare Access guards the Facilitator paths
 * (`FacilitatorAccess.ts`) and the Durable Object verifies the Access JWT.
 * `alchemy dev` runs this same Worker and Durable Object locally in workerd,
 * with local SQLite storage for the object, no Access, and the stand-in
 * Facilitator identity.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { EMBED_PAGE_PREFIX } from "@workshop/domain"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { WORKSHOP_DOMAIN } from "./FacilitatorAccess.ts"
import WorkshopObject, { WORKSHOP_LOCATION_HINT, WORKSHOP_OBJECT_NAME } from "./WorkshopObject.ts"

export default class Worker extends Cloudflare.Worker<Worker>()(
  "Worker",
  {
    main: import.meta.url,
    domain: WORKSHOP_DOMAIN,
    // True only under `alchemy dev`, where it turns on the stand-in Facilitator identity.
    env: { ALCHEMY_DEV: Alchemy.ALCHEMY_DEV },
    assets: {
      directory: "./dist",
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
      // Embeds sit in iframes on any site (a Slidev deck); every other page keeps default framing.
      headers: `${EMBED_PAGE_PREFIX}*\n  Content-Security-Policy: frame-ancestors *\n`
    }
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
