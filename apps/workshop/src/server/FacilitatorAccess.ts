import * as Cloudflare from "@alchemy.run/cloudflare"
import { DASHBOARD_PATH } from "@workshop/domain"
import * as Alchemy from "alchemy"
import { Config, Effect } from "effect"

export const WORKSHOP_DOMAIN = "workshop.effect.website"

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
 * Cloudflare allows one email one-time PIN method per account and it already
 * exists, so the stack looks it up rather than owning it.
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
