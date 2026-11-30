import { BrowserHost } from "@effect/ui/html"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { WorkshopPage } from "./WorkshopPage.ts"

const Main = BrowserHost.mount(WorkshopPage, {}, document.getElementById("app")!).pipe(
  Layer.provide(FetchHttpClient.layer)
)

Layer.launch(Main).pipe(Effect.runFork)
