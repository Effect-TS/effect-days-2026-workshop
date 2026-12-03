import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Story } from "effect/ui/testing"
import { App, AppMessage } from "./App.ts"
import { AppRoute } from "./routes.ts"
import { favouriteId, presentationId } from "./testing/Samples.ts"

describe("App", () => {
  it.effect("follows the Router from the route it starts at", () =>
    Effect.gen(function*() {
      const s = yield* Story.make(App, { route: AppRoute.Dashboard() })
      assert.deepStrictEqual(s.model.route, AppRoute.Dashboard())
      assert.deepStrictEqual(s.subscriptions, ["effect/ui/Router"])

      for (
        const route of [
          AppRoute.Join({ search: { code: "effect-days" } }),
          AppRoute.Dashboard({ search: { presentation: presentationId } }),
          AppRoute.Results({ params: { pollId: favouriteId } }),
          AppRoute.Present({ params: { presentationId } })
        ]
      ) {
        s.subscription("effect/ui/Router", AppMessage.ChangedRoute({ route }))
          .expectNone()
        assert.deepStrictEqual(s.model.route, route)
      }
    }))
})
