/**
 * Workshop configuration read through Effect Config.
 *
 * Local defaults let `pnpm dev` work with zero setup. Set `JOIN_CODE` and
 * `FACILITATOR_SECRET` in the environment before deploying live.
 */
import { Config, Redacted } from "effect"

export const WorkshopConfig = Config.all({
  joinCode: Config.String("JOIN_CODE").pipe(Config.withDefault("effect-days-2026")),
  facilitatorSecret: Config.Redacted("FACILITATOR_SECRET").pipe(Config.withDefault(Redacted.make("dev-facilitator")))
})
