/**
 * Shared Cloudflare infrastructure resources for the Workshop stack:
 * - {@link WorkshopDb}: the D1 SQLite database holding Presentations, Polls,
 *   Responses and Embed Keys, migrated on deploy from `apps/workshop/migrations/`.
 * - {@link WorkshopChangesQueue}: the Queue that decouples database writes in
 *   `Worker.ts` from WebSocket fan-out in `LiveHub.ts`.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"

/** The D1 database holding the Workshop's authoritative state. */
export const WorkshopDb = Cloudflare.D1.Database("WorkshopDb", {
  primaryLocationHint: "weur",
  migrations: "./migrations"
})

/** Queue carrying committed `WorkshopChange` events from `Worker` to `LiveHub`. */
export const WorkshopChangesQueue = Cloudflare.Queues.Queue("WorkshopChanges")

/** There is exactly one Workshop, so there is one LiveHub object, addressed by this name. */
export const LIVE_HUB_NAME = "workshop"

/** The venue is in Livorno: place the LiveHub object in Western Europe. */
export const LIVE_HUB_LOCATION_HINT = "weur"

/** Internal headers set by `Worker` after authenticating a WebSocket upgrade and stripped on ingress. */
export const LIVE_TAGS_HEADER = "x-workshop-live-tags"
export const LIVE_FIRST_MESSAGE_HEADER = "x-workshop-live-first-message"
