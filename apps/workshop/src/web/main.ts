import { BrowserHost } from "@effect/ui/html"
import { PollId, PresentationId } from "@workshop/domain"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { makeApiClient, setStandInFacilitatorCookie } from "./ApiClient.ts"
import { DashboardPage } from "./DashboardPage.ts"
import { EMBED_KEYS_PATH, EmbedKeysPage } from "./EmbedKeysPage.ts"
import { EmbedPage } from "./EmbedPage.ts"
import { ParticipantPage } from "./ParticipantPage.ts"
import { PresenterPage } from "./PresenterPage.ts"
import { ResultsPage } from "./ResultsPage.ts"

/**
 * Facilitator pages live under `/dashboard`, the path prefix Cloudflare Access
 * guards. Participants join at `/join`. Embeds (public, frameable) live at
 * `/embed/polls/:pollId`. Any other path goes to the Dashboard.
 */
const DASHBOARD_PATH = "/dashboard"

const app = document.getElementById("app")!
const isDashboardPath = location.pathname === DASHBOARD_PATH || location.pathname.startsWith(`${DASHBOARD_PATH}/`)
const resultsMatch = /^\/dashboard\/polls\/(\d+)\/results\/?$/.exec(location.pathname)
const embedMatch = /^\/embed\/polls\/(\d+)\/?$/.exec(location.pathname)
const presentMatch = /^\/dashboard\/presentations\/(\d+)\/present\/?$/.exec(location.pathname)

const Main = Layer.unwrap(
  Effect.gen(function* () {
    if (location.pathname === "/join" || location.pathname === "/join/") {
      const joinFailed = yield* joinWithCodeFromUrl
      return BrowserHost.mount(ParticipantPage, { joinFailed }, app)
    }
    if (embedMatch !== null) {
      document.body.classList.add("embed-body")
      return BrowserHost.mount(EmbedPage, { pollId: PollId.make(Number(embedMatch[1])) }, app)
    }
    if (location.pathname === EMBED_KEYS_PATH || location.pathname === `${EMBED_KEYS_PATH}/`) {
      return BrowserHost.mount(EmbedKeysPage, {}, app)
    }
    if (resultsMatch !== null) {
      return BrowserHost.mount(ResultsPage, { pollId: PollId.make(Number(resultsMatch[1])) }, app)
    }
    if (presentMatch !== null) {
      setStandInFacilitatorCookie()
      return BrowserHost.mount(PresenterPage, { presentationId: PresentationId.make(Number(presentMatch[1])) }, app)
    }
    if (!isDashboardPath) {
      location.replace(DASHBOARD_PATH)
      return Layer.empty
    }
    return BrowserHost.mount(DashboardPage, {}, app)
  })
).pipe(Layer.provide(FetchHttpClient.layer))

/**
 * The join URL is `/join?code=<Join Code>`. With a code, joins (setting the
 * Participant cookie) and drops the code from the address bar, so reloading
 * later reuses the cookie. Returns true when the code was wrong or the request
 * failed. Without a code, the existing cookie decides.
 */
const joinWithCodeFromUrl = Effect.gen(function* () {
  const code = new URLSearchParams(location.search).get("code")
  if (code === null) {
    return false
  }
  const client = yield* makeApiClient
  const joined = yield* client.participant.join({ payload: { joinCode: code } }).pipe(
    Effect.as(true),
    Effect.catch(() => Effect.succeed(false))
  )
  if (joined) {
    history.replaceState(null, "", "/join")
  }
  return !joined
})

// Last, so everything above is defined before the app starts running.
Layer.launch(Main).pipe(Effect.runFork)
