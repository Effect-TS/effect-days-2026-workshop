/**
 * The Cloudflare Access application in front of everything only Facilitators
 * may reach (ADR 0004): the Dashboard paths, which include the Presenter View,
 * the Facilitator API and the Presenter View's live socket. Participant,
 * results and embed paths stay open.
 *
 * Facilitators sign in with an email one-time PIN, and only the addresses in
 * `FACILITATOR_EMAILS` (comma separated) are allowed. A session lasts a day,
 * so one sign-in covers the whole Workshop.
 *
 * The resources are deploy-time only: `alchemy.run.ts` calls
 * `protectFacilitatorPaths`.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import { DASHBOARD_PATH } from "@workshop/domain"
import * as Alchemy from "alchemy"
import { Config, Effect } from "effect"

export const WORKSHOP_DOMAIN = "workshop.effect.website"

/**
 * Path prefixes behind Access. Each covers everything below it.
 * `/api/live/presentations` is the Presenter View's live socket.
 */
export const FACILITATOR_PATHS = [
  DASHBOARD_PATH,
  "/api/facilitator",
  "/api/live/presentations"
] as const

const SESSION_DURATION = "24h"

const FacilitatorEmails = Config.String("FACILITATOR_EMAILS").pipe(
  Config.map((value) =>
    value
      .split(",")
      .map((email) => email.trim())
      .filter((email) => email.length > 0)
  )
)

/**
 * The account's email one-time PIN login method. Cloudflare allows one per
 * account and it already exists, so the stack looks it up rather than owning
 * it: deploys never change it and `alchemy destroy` never deletes it.
 */
export const OneTimePin = Cloudflare.Access.IdentityProvider.lookup({
  type: "onetimepin"
})

export const FacilitatorAccess = Cloudflare.Access.Application(
  "FacilitatorAccess",
  Effect.gen(function*() {
    const emails = yield* FacilitatorEmails.pipe(Effect.orDie)
    const destinations = FACILITATOR_PATHS.map((path) => ({
      type: "public" as const,
      uri: `${WORKSHOP_DOMAIN}${path}`
    }))

    return {
      type: "self_hosted" as const,
      name: "Workshop Facilitators",
      domain: `${WORKSHOP_DOMAIN}${FACILITATOR_PATHS[0]}`,
      destinations,
      sessionDuration: SESSION_DURATION,
      allowedIdps: [OneTimePin.identityProviderId],
      autoRedirectToIdentity: true,
      policies: [
        {
          name: "Facilitators",
          decision: "allow" as const,
          include: emails.map((email) => ({ email })),
          sessionDuration: SESSION_DURATION
        }
      ]
    }
  })
)

/**
 * Puts Cloudflare Access in front of `worker`'s Facilitator paths and binds
 * what `FacilitatorIdentity.FacilitatorIdentityLayer` reads into its env (shared by the Durable
 * Object): the team domain from config as `CLOUDFLARE_ACCESS_TEAM_DOMAIN`, and
 * this application's audience as `CLOUDFLARE_ACCESS_AUD`.
 *
 * Under `alchemy dev` it does nothing: there is no Access in front of the app,
 * and `ALCHEMY_DEV` turns on the stand-in Facilitator identity.
 */
export const protectFacilitatorPaths = Effect.fnUntraced(
  function*(worker: Cloudflare.Worker) {
    if (yield* Alchemy.ALCHEMY_DEV) {
      return
    }

    const teamDomain = yield* Config.String("CLOUDFLARE_ACCESS_TEAM_DOMAIN")
    const access = yield* FacilitatorAccess

    yield* worker.bind`FacilitatorAccess`({
      bindings: [
        {
          type: "plain_text",
          name: "CLOUDFLARE_ACCESS_TEAM_DOMAIN",
          text: teamDomain
        },
        { type: "plain_text", name: "CLOUDFLARE_ACCESS_AUD", text: access.aud }
      ]
    })
  }
)
