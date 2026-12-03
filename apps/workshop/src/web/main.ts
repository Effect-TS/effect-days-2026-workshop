import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"

const DEVTOOLS_SERVER = "http://127.0.0.1:4774"

/**
 * Vite replaces `import.meta.env.MODE` at build time, so a production build
 * drops this import and ships no devtools.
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

const telemetryLayer = (): Layer.Layer<never> =>
  import.meta.env.MODE === "development" &&
    import.meta.env.VITE_TELEMETRY !== "off"
    ? Layer.unwrap(
      Effect.promise(() => import("./services/Telemetry.ts")).pipe(
        Effect.map(({ TelemetryLayer }) => TelemetryLayer)
      )
    )
    : Layer.empty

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
