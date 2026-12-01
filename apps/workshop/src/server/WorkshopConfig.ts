/**
 * Workshop secrets read through Effect Config: `.env` locally, Infisical in
 * production. The Durable Object reads them in its Init phase, which also
 * makes Alchemy bind them to the Worker at deploy time.
 *
 * Local defaults let `pnpm dev` work with zero setup. Set both in Infisical
 * before deploying.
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

export const config = Config.all({
  joinCode: Config.Redacted("JOIN_CODE").pipe(Config.withDefault(Redacted.make("effect-days-2026"))),
  participantCookieKey: Config.Redacted("PARTICIPANT_COOKIE_KEY").pipe(
    Config.withDefault(Redacted.make("dev-participant-cookie-key"))
  )
})
