/**
 * Workshop secrets read through Effect Config: `.env` locally, Infisical in
 * production. The Durable Object reads them in its Init phase, which also
 * makes Alchemy bind them to the Worker at deploy time.
 *
 * Under `alchemy dev` (`ALCHEMY_DEV` true) public defaults let `pnpm dev`
 * work with zero setup. Anywhere else a missing value fails, like the Access
 * config in `FacilitatorIdentity.ts`: set both in Infisical before deploying.
 */
import { Config, Context, Redacted } from "effect"

export class WorkshopConfig extends Context.Service<
  WorkshopConfig,
  {
    /** The secret every device needs to join as a Participant. */
    readonly joinCode: Redacted.Redacted<string>
    /** The HMAC key that signs Participant cookies. */
    readonly participantCookieKey: Redacted.Redacted<string>
  }
>()("workshop/WorkshopConfig") {}

export const config = Config.Boolean("ALCHEMY_DEV").pipe(
  Config.withDefault(false),
  Config.flatMap((dev) =>
    Config.all({
      joinCode: secret("JOIN_CODE", dev, "effect-days-2026"),
      participantCookieKey: secret("PARTICIPANT_COOKIE_KEY", dev, "dev-participant-cookie-key")
    })
  )
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** A secret that falls back to a public `devDefault` only under `alchemy dev`. */
const secret = (name: string, dev: boolean, devDefault: string) =>
  dev ? Config.Redacted(name).pipe(Config.withDefault(Redacted.make(devDefault))) : Config.Redacted(name)
