import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"

/** The devtools MCP server (`effect-ui-devtools`, port 4774 by default). */
const DEVTOOLS_SERVER = "http://127.0.0.1:4774"

/**
 * The Effect UI devtools overlay, which also streams the message log to the
 * MCP server that `pnpm devtools` runs. Only the dev build (`pnpm dev` builds
 * with `--mode development`) includes it. Vite replaces `import.meta.env.MODE`
 * at build time, so a production build drops the import and ships no devtools.
 */
const devToolsLayer = (): Layer.Layer<never> =>
  import.meta.env.MODE === "development"
    ? Layer.unwrap(
      Effect.promise(() => import("@effect/ui-devtools")).pipe(
        Effect.map(({ DevTools }) =>
          DevTools.layer({ server: DEVTOOLS_SERVER })
        )
      )
    )
    : Layer.empty

/**
 * Exports traces, logs and metrics to the local Grafana stack (`Telemetry.ts`).
 * Like the devtools, only the dev build includes it. Build with
 * `VITE_TELEMETRY=off` to leave it out of the dev build too.
 */
const telemetryLayer = (): Layer.Layer<never> =>
  import.meta.env.MODE === "development" &&
    import.meta.env.VITE_TELEMETRY !== "off"
    ? Layer.unwrap(
      Effect.promise(() => import("./telemetry/Telemetry.ts")).pipe(
        Effect.map(({ TelemetryLayer }) => TelemetryLayer)
      )
    )
    : Layer.empty

/**
 * Mounts the app at the current URL. Each page provides its own Layers, so
 * only the platform's are provided here: the Router, the HTTP client, the
 * devtools and telemetry.
 */
const Main = Layer.suspend(() =>
  BrowserHost.mount(
    App,
    Router.props(AppRoute),
    document.getElementById("app")!
  )
).pipe(
  Layer.provide([
    BrowserRouter.layer({ routes: AppRoute }),
    FetchHttpClient.layer,
    devToolsLayer(),
    telemetryLayer()
  ])
)

// A browser can cache a failed chunk request and fail every later load of
// that page, so reload when Vite reports one.
window.addEventListener("vite:preloadError", () => location.reload())

Layer.launch(Main).pipe(Effect.runFork)
