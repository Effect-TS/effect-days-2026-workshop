/**
 * The paths must agree with `@workshop/domain` `PagePaths.ts`, which the
 * server and the decks use (`test/Routes.test.ts` checks it).
 */
import { PollId, PresentationId } from "@workshop/domain"
import { Schema, SchemaTransformation } from "effect"
import { Route } from "effect/ui"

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
    Join: Route.make("/join", {
      search: { code: Schema.optional(Schema.String) }
    }),
    Poll: Route.make("/poll"),
    Dashboard: Route.make("/dashboard", {
      search: {
        presentation: Schema.optional(PresentationId),
        new: Schema.optional(PresentFlag)
      }
    }),
    Participants: Route.make("/dashboard/participants"),
    PresenterTokens: Route.make("/dashboard/presenter-tokens"),
    Results: Route.make("/dashboard/polls/:pollId/results", {
      params: { pollId: PollId }
    }),
    Present: Route.make("/dashboard/presentations/:presentationId/present", {
      params: { presentationId: PresentationId }
    })
  },
  Route.redirect("/*", () => ({ _tag: "Dashboard", params: {}, search: {} }))
)
export type AppRoute = typeof AppRoute.Type
