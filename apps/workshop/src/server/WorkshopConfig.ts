import { Config, Context, Redacted } from "effect"

export class WorkshopConfig extends Context.Service<
  WorkshopConfig,
  {
    /** Only the starting Join Code: once stored, it is never read again. */
    readonly joinCode: Redacted.Redacted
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

const secret = (
  name: string,
  { dev, devDefault }: { readonly dev: boolean; readonly devDefault: string }
) =>
  dev
    ? Config.Redacted(name).pipe(Config.withDefault(Redacted.make(devDefault)))
    : Config.Redacted(name)
