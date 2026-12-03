/**
 * Every page of the app, as typed routes. The paths agree with
 * `@workshop/domain` `PagePaths.ts`, which the server and the decks use
 * (`test/Routes.test.ts` checks it).
 */
import { PollId, PresentationId } from "@workshop/domain"
import { Schema, SchemaTransformation } from "effect"
import { Route } from "effect/ui"

/**
 * A search key that counts when present, whatever its value: `?new` and
 * `?new=` both decode to `true`. Printed as `new=`.
 */
const PresentFlag = Schema.String.pipe(
  Schema.decodeTo(
    Schema.Literal(true),
    SchemaTransformation.transform({
      decode: () => true as const,
      encode: () => ""
    })
  )
)

export const AppRoute = Route.union(
  {
    /** The Participant View. Opened with `?code=<Join Code>` from the QR code, it joins and drops the code. */
    Join: Route.make("/join", {
      search: { code: Schema.optional(Schema.String) }
    }),
    /** The Facilitators' Dashboard. `?new` opens the New Presentation dialog once. */
    Dashboard: Route.make("/dashboard", {
      search: {
        presentation: Schema.optional(PresentationId),
        new: Schema.optional(PresentFlag)
      }
    }),
    Participants: Route.make("/dashboard/participants"),
    EmbedKeys: Route.make("/dashboard/embed-keys"),
    Results: Route.make("/dashboard/polls/:pollId/results", {
      params: { pollId: PollId }
    }),
    /** The full-screen Presenter View of one Presentation. */
    Present: Route.make("/dashboard/presentations/:presentationId/present", {
      params: { presentationId: PresentationId }
    })
  },
  // Any other path, `/` included, goes to the Dashboard.
  Route.redirect("/*", () => ({ _tag: "Dashboard", params: {}, search: {} }))
)
export type AppRoute = typeof AppRoute.Type
