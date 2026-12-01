import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Infisical from "@alchemy.run/infisical"
import * as Alchemy from "alchemy"
import { Effect, Layer } from "effect"
import { protectFacilitatorPaths } from "./src/server/FacilitatorAccess.ts"
import Worker from "./src/server/Worker.ts"

const INFISICAL_PROJECT = "effect-days-2026-workshop-x6rz"

const StateLayer = Layer.unwrap(
  Effect.map(Alchemy.Stage, (stage) => (stage === "prod" ? Cloudflare.state() : Alchemy.localState()))
)

export default Alchemy.Stack(
  "Workshop",
  {
    providers: Cloudflare.providers(),
    state: StateLayer,
    secrets: ({ stage }) =>
      stage === "prod"
        ? Infisical.Secrets({ project: INFISICAL_PROJECT, environment: "prod" })
        : Alchemy.Secrets.DotEnv()
  },
  Effect.gen(function* () {
    const worker = yield* Worker
    yield* protectFacilitatorPaths(worker)
    return { url: worker.url.as<string>() }
  })
)
