import { BrowserHost } from "@effect/ui/html"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { DashboardPage } from "./DashboardPage.ts"

const Main = BrowserHost.mount(DashboardPage, {}, document.getElementById("app")!).pipe(
  Layer.provide(FetchHttpClient.layer)
)

Layer.launch(Main).pipe(Effect.runFork)
