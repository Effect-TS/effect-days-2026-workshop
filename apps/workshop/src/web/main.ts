import { BrowserHost } from "@effect/ui/html"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { WorkshopPage } from "./WorkshopPage.ts"

const initialJoinCode = new URLSearchParams(location.search).get("code") ?? ""

const Main = BrowserHost.mount(
  WorkshopPage,
  { initialJoinCode, origin: location.origin },
  document.getElementById("app")!
).pipe(Layer.provide(FetchHttpClient.layer))

Layer.launch(Main).pipe(Effect.runFork)
