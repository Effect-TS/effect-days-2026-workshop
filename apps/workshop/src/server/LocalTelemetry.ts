/**
 * The local telemetry stack `alchemy dev` starts: one `grafana/otel-lgtm`
 * container (Grafana, Loki, Tempo, Prometheus and an OpenTelemetry collector)
 * with Grafana on http://localhost:3000 and OTLP/HTTP on 127.0.0.1:4318, and
 * the Workshop dashboard provisioned from `telemetry/grafana`.
 *
 * Deploy-time only: `alchemy.run.ts` yields {@link LocalTelemetryStack}.
 *
 * - Only under `alchemy dev` on a non-production stage. A deploy never plans a
 *   Docker resource.
 * - Off, with one line saying why, when `TELEMETRY=off`, when
 *   `OTEL_EXPORTER_OTLP_ENDPOINT` points somewhere else, when there is no
 *   container runtime or it doesn't answer, or when port 3000 or 4318 belongs
 *   to another process. These are checked before the container is declared,
 *   so the Docker provider never fails the dev run.
 * - The container outlives `alchemy dev`, like a local database, and is
 *   reused by the next run. Its data lives in the `workshop-telemetry-data`
 *   volume. Both are retained: Alchemy forgets them when the stack drops the
 *   container (telemetry turned off, `alchemy destroy`) and never removes
 *   them, so turning telemetry off can't wipe its data. README "Telemetry"
 *   has the commands that stop and remove them.
 * - `Docker.Container` waits for `docker create` (which pulls the image the
 *   first time) and `docker start`, not for Grafana to be ready. The Worker
 *   doesn't depend on the container, so it starts alongside it.
 */
import * as Docker from "@alchemy.run/docker"
import * as Alchemy from "alchemy"
import { Config, Data, Duration, Effect, Option, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import * as Net from "node:net"
import { OtlpTarget } from "./OtlpConfig.ts"

export const CONTAINER_NAME = "workshop-telemetry"
export const VOLUME_NAME = "workshop-telemetry-data"
export const IMAGE = "docker.io/grafana/otel-lgtm:0.41.2"
export const GRAFANA_PORT = 3000
export const OTLP_HTTP_PORT = 4318

/** Where the Worker exports under `alchemy dev` when the stack runs. IPv4: the ports are published on 127.0.0.1 only. */
export const LOCAL_OTLP_ENDPOINT = `http://127.0.0.1:${OTLP_HTTP_PORT}`

/**
 * Declares the telemetry container when it can run, and returns the OTLP
 * endpoint the Worker should export to, or none. Never fails: anything that
 * keeps the stack from running turns telemetry off with one log line.
 */
export const LocalTelemetryStack = Effect.gen(function*() {
  const decision = yield* decide
  if (Decision.$is("Silent")(decision)) {
    return Option.none<string>()
  }

  if (Decision.$is("Skip")(decision)) {
    yield* Effect.logWarning(decision.message)

    return Option.none<string>()
  }

  yield* Docker.Container("Telemetry", {
    name: CONTAINER_NAME,
    image: IMAGE,
    ports: [
      { external: `127.0.0.1:${GRAFANA_PORT}`, internal: GRAFANA_PORT },
      { external: `127.0.0.1:${OTLP_HTTP_PORT}`, internal: OTLP_HTTP_PORT }
    ],
    volumes: [
      { hostPath: VOLUME_NAME, containerPath: "/data" },
      {
        hostPath: decision.dashboards,
        containerPath: DASHBOARDS_PATH,
        readOnly: true
      },
      {
        hostPath: decision.provider,
        containerPath: PROVIDER_PATH,
        readOnly: true
      }
    ],
    environment: {
      GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH:
        `${DASHBOARDS_PATH}/workshop.json`
    },
    // The image has none. Reported by `docker ps`; nothing waits for it.
    healthcheck: {
      cmd: ["CMD", "/otel-lgtm/docker/healthcheck.sh"],
      interval: "10 seconds",
      timeout: "5 seconds",
      retries: 3,
      startPeriod: "2 minutes"
    },
    start: true
  }).pipe(Alchemy.RemovalPolicy.retain(), Alchemy.AdoptPolicy.adopt())

  return Option.some(LOCAL_OTLP_ENDPOINT)
})

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Where the image's Grafana reads dashboard providers, and where ours finds the dashboards. */
const PROVIDER_PATH =
  "/otel-lgtm/grafana/conf/provisioning/dashboards/workshop.yaml"
const DASHBOARDS_PATH = "/otel-lgtm/workshop-dashboards"

/** Whether to run the stack: say nothing (not `alchemy dev`), skip it with a line saying why, or run it. */
type Decision = Data.TaggedEnum<{
  Silent: {}
  Skip: { readonly message: string }
  Run: { readonly dashboards: string; readonly provider: string }
}>
const Decision = Data.taggedEnum<Decision>()

const off = (reason: string) =>
  Decision.Skip({ message: `Telemetry is off: ${reason}` })

const TelemetrySwitch = Config.String("TELEMETRY").pipe(
  Config.withDefault("on")
)
/** The CLI `@alchemy.run/docker` runs: `DOCKER_BIN`, else `docker`. */
const DockerBin = Config.String("DOCKER_BIN").pipe(Config.withDefault("docker"))

const decide = Effect.gen(function*() {
  const stage = yield* Alchemy.Stage
  if (!(yield* Alchemy.ALCHEMY_DEV) || stage === "prod") {
    return Decision.Silent()
  }

  if (
    ["off", "false", "0"].includes(
      (yield* TelemetrySwitch).trim().toLowerCase()
    )
  ) {
    return off("TELEMETRY=off is set.")
  }

  const maybeConfigured = yield* OtlpTarget
  if (Option.isSome(maybeConfigured)) {
    return Decision.Skip({
      message:
        `Telemetry: exporting to ${maybeConfigured.value.endpoint} (OTEL_EXPORTER_OTLP_ENDPOINT); not starting the local Grafana stack.`
    })
  }

  const bin = yield* DockerBin
  const container = yield* inspectContainer(bin)
  if (ContainerState.$is("Unavailable")(container)) {
    return off(container.reason)
  }

  if (!ContainerState.$is("Running")(container)) {
    // Something else holds a port only if our container doesn't.
    for (const port of [GRAFANA_PORT, OTLP_HTTP_PORT]) {
      if (yield* isListening(port)) {
        return off(`port ${port} is already in use by another process.`)
      }
    }
  }

  if (ContainerState.$is("Stopped")(container)) {
    // Alchemy sees an unchanged container and leaves a stopped one stopped.
    const started = yield* run(bin, ["container", "start", CONTAINER_NAME])
    if (started.exitCode !== 0) {
      return off(
        `\`${bin} container start ${CONTAINER_NAME}\` failed: ${
          firstLine(started.stderr)
        }`
      )
    }
  }

  const path = yield* Path.Path
  const telemetry = yield* path.fromFileUrl(
    new URL("../../../../telemetry/grafana/", import.meta.url)
  )

  return Decision.Run({
    dashboards: path.join(telemetry, "dashboards"),
    provider: path.join(
      telemetry,
      "provisioning",
      "dashboards",
      "workshop.yaml"
    )
  })
}).pipe(
  Effect.catchCause((cause) =>
    Effect.succeed(
      off(`the container runtime check failed: ${firstLine(String(cause))}`)
    )
  )
)

type ContainerState = Data.TaggedEnum<{
  Unavailable: { readonly reason: string }
  Absent: {}
  Stopped: {}
  Running: {}
}>
const ContainerState = Data.taggedEnum<ContainerState>()

/**
 * One CLI call that both checks the runtime answers and finds our container.
 * Podman and Docker both report a missing container as "no such container"
 * (Podman also says "no such object").
 */
const inspectContainer = (
  bin: string
): Effect.Effect<
  ContainerState,
  never,
  ChildProcessSpawner.ChildProcessSpawner
> =>
  run(bin, [
    "container",
    "inspect",
    "--format",
    "{{.State.Status}}",
    CONTAINER_NAME
  ]).pipe(
    Effect.map((result) => {
      if (result.exitCode === 0) {
        return result.stdout.trim() === "running"
          ? ContainerState.Running()
          : ContainerState.Stopped()
      }

      if (/no such (container|object)/i.test(result.stderr)) {
        return ContainerState.Absent()
      }

      return ContainerState.Unavailable({
        reason: `the container runtime isn't answering (\`${bin}\`: ${
          firstLine(result.stderr)
        })`
      })
    }),
    Effect.timeoutOrElse({
      duration: Duration.seconds(10),
      orElse: () =>
        Effect.succeed(
          ContainerState.Unavailable({
            reason:
              `\`${bin}\` didn't answer within 10 seconds; is the container runtime running?`
          })
        )
    }),
    Effect.orElseSucceed(() =>
      ContainerState.Unavailable({
        reason:
          `\`${bin}\` isn't on PATH. Install Docker, OrbStack or Podman to get the local Grafana stack.`
      })
    )
  )

/** Runs a CLI to completion and collects its exit code and output. */
const run = Effect.fnUntraced(
  function*(bin: string, args: ReadonlyArray<string>) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawner.spawn(
      ChildProcess.make(bin, [...args], {
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe"
      })
    )

    return yield* Effect.all(
      {
        exitCode: child.exitCode,
        stdout: Stream.mkString(Stream.decodeText(child.stdout)),
        stderr: Stream.mkString(Stream.decodeText(child.stderr))
      },
      { concurrency: "unbounded" }
    )
  },
  Effect.scoped
)

/** Whether something accepts TCP connections on 127.0.0.1:`port`. */
const isListening = (port: number): Effect.Effect<boolean> =>
  Effect.callback<boolean>((resume) => {
    const socket = Net.connect({ host: "127.0.0.1", port })
    socket.setTimeout(1000)
    const settle = (listening: boolean) => {
      socket.destroy()
      resume(Effect.succeed(listening))
    }
    socket.once("connect", () => settle(true))
    socket.once("timeout", () => settle(true))
    socket.once("error", () => settle(false))
    return Effect.sync(() => socket.destroy())
  })

const firstLine = (text: string) => text.trim().split("\n")[0] ?? ""
