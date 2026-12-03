import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Docker from "@alchemy.run/docker"
import * as Infisical from "@alchemy.run/infisical"
import * as Alchemy from "alchemy"
import { Effect, Layer } from "effect"
import { protectFacilitatorPaths } from "./src/server/FacilitatorAccess.ts"
import { LocalTelemetryStack } from "./src/server/LocalTelemetry.ts"
import { LocalCollector } from "./src/server/OtlpConfig.ts"
import Worker from "./src/server/Worker.ts"

const INFISICAL_PROJECT = "effect-days-2026-workshop-x6rz"

const StateLayer = Layer.unwrap(
  Effect.map(
    Alchemy.Stage,
    (stage) => (stage === "prod" ? Cloudflare.state() : Alchemy.localState())
  )
)

const DevProviders = Layer.mergeAll(Cloudflare.providers(), Docker.providers())

/**
 * Docker only outside production, for the local telemetry stack
 * (`LocalTelemetry.ts`). Production never declares a Docker resource, so it
 * doesn't register the providers (CI has no Docker).
 */
const ProvidersLayer = Layer.unwrap(
  Effect.map(Alchemy.Stage, (stage) =>
    stage === "prod"
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- production yields no Docker resource
      ? (Cloudflare.providers() as typeof DevProviders)
      : DevProviders)
)

export default Alchemy.Stack(
  "Workshop",
  {
    providers: ProvidersLayer,
    state: StateLayer,
    secrets: ({ stage }) =>
      stage === "prod"
        ? Infisical.Secrets({ project: INFISICAL_PROJECT, environment: "prod" })
        : Alchemy.Secrets.DotEnv()
  },
  Effect.gen(function*() {
    // Under `alchemy dev` only: the Grafana stack, and its endpoint for the Worker's env.
    const collector = yield* LocalTelemetryStack
    const worker = yield* Worker.pipe(
      Effect.provideService(LocalCollector, collector)
    )
    yield* protectFacilitatorPaths(worker)

    return { url: worker.url.as<string>() }
  })
)
