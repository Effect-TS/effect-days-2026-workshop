import { Schema } from "effect"

/** How a Facilitator's action went: done, or refused with the words to show. */
export const ActionResult = Schema.Union([
  Schema.Struct({ ok: Schema.Literal(true) }),
  Schema.Struct({ ok: Schema.Literal(false), error: Schema.String })
])
export type ActionResult = typeof ActionResult.Type
