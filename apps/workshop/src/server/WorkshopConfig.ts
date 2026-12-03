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
    /**
     * The starting Join Code. The Workshop room service stores it the first
     * time it starts; after that Facilitators change it from the Dashboard,
     * and this value is no longer read.
     */
    readonly joinCode: Redacted.Redacted
    /** The HMAC key that signs Participant cookies. */
    readonly participantCookieKey: Redacted.Redacted
  }
>()("workshop/WorkshopConfig") {}

export const config = Config.Boolean("ALCHEMY_DEV").pipe(
  Config.withDefault(false),
  Config.flatMap((dev) =>
    Config.all({
      joinCode: secret("JOIN_CODE", { dev, devDefault: "effect-days-2026" }),
      participantCookieKey: secret("PARTICIPANT_COOKIE_KEY", {
        dev,
        devDefault: "dev-participant-cookie-key"
      })
    })
  )
)

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** A secret that falls back to a public `devDefault` only under `alchemy dev`. */
const secret = (
  name: string,
  { dev, devDefault }: { readonly dev: boolean; readonly devDefault: string }
) =>
  dev
    ? Config.Redacted(name).pipe(Config.withDefault(Redacted.make(devDefault)))
    : Config.Redacted(name)
