import { BrowserHost } from "@effect/ui/html"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { DashboardPage } from "./DashboardPage.ts"

/**
 * The Dashboard lives under `/dashboard`, the path prefix Cloudflare Access
 * guards for Facilitators. Other paths are left for Participants; until the
 * Participant View exists they send you to the Dashboard.
 */
const DASHBOARD_PATH = "/dashboard"

if (location.pathname === DASHBOARD_PATH || location.pathname.startsWith(`${DASHBOARD_PATH}/`)) {
  const Main = BrowserHost.mount(DashboardPage, {}, document.getElementById("app")!).pipe(
    Layer.provide(FetchHttpClient.layer)
  )
  Layer.launch(Main).pipe(Effect.runFork)
} else {
  location.replace(DASHBOARD_PATH)
}
