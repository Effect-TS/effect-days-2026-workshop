import { BrowserHost } from "effect/ui/html"
import {
  DASHBOARD_PATH,
  EMBED_JOIN_PATH,
  EMBED_KEYS_PATH,
  JOIN_PATH,
  NEW_PRESENTATION_PARAM,
  PollId,
  PARTICIPANTS_PATH,
  PRESENTATION_PARAM,
  PresentationId
} from "@workshop/domain"
import { Effect, Layer, Option } from "effect"
import { FetchHttpClient } from "effect/http"
import { makeApiClient } from "./ApiClient.ts"
import { DashboardPage } from "./dashboard/DashboardPage.ts"
import { EmbedKeysPage } from "./embedKeys/EmbedKeysPage.ts"
import { EmbedPage } from "./EmbedPage.ts"
import { JoinEmbedPage } from "./JoinEmbedPage.ts"
import { ParticipantPage } from "./participant/ParticipantPage.ts"
import { ParticipantsPage } from "./participants/ParticipantsPage.ts"
import { PresenterPage } from "./presenter/PresenterPage.ts"
import { ResultsPage } from "./ResultsPage.ts"
import { withOutcome } from "./Spans.ts"

/** The devtools MCP server (`effect-ui-devtools`, port 4774 by default). */
const DEVTOOLS_SERVER = "http://127.0.0.1:4774"

/** Routes each page path (`@workshop/domain` `PagePaths.ts`) to its page. Any other path goes to the Dashboard. */
const app = document.getElementById("app")!
const isDashboardPath = location.pathname === DASHBOARD_PATH || location.pathname.startsWith(`${DASHBOARD_PATH}/`)
const resultsMatch = /^\/dashboard\/polls\/(\d+)\/results\/?$/.exec(location.pathname)
const embedMatch = /^\/embed\/polls\/(\d+)\/?$/.exec(location.pathname)
const presentMatch = /^\/dashboard\/presentations\/(\d+)\/present\/?$/.exec(location.pathname)

const Main = Layer.unwrap(
  Effect.gen(function* () {
    if (location.pathname === JOIN_PATH || location.pathname === `${JOIN_PATH}/`) {
      const joinFailed = yield* joinWithCodeFromUrl

      return BrowserHost.mount(ParticipantPage, { joinFailed }, app)
    }

    if (location.pathname === EMBED_JOIN_PATH || location.pathname === `${EMBED_JOIN_PATH}/`) {
      document.body.classList.add("embed-body")
      if (new URLSearchParams(location.search).get("theme") === "dark") {
        document.body.classList.add("embed-dark")
      }

      return BrowserHost.mount(JoinEmbedPage, {}, app)
    }

    if (embedMatch !== null) {
      document.body.classList.add("embed-body")

      return BrowserHost.mount(EmbedPage, { pollId: PollId.make(Number(embedMatch[1])) }, app)
    }

    if (location.pathname === PARTICIPANTS_PATH || location.pathname === `${PARTICIPANTS_PATH}/`) {
      return BrowserHost.mount(ParticipantsPage, {}, app)
    }

    if (location.pathname === EMBED_KEYS_PATH || location.pathname === `${EMBED_KEYS_PATH}/`) {
      return BrowserHost.mount(EmbedKeysPage, {}, app)
    }

    if (resultsMatch !== null) {
      return BrowserHost.mount(ResultsPage, { pollId: PollId.make(Number(resultsMatch[1])) }, app)
    }

    if (presentMatch !== null) {
      return BrowserHost.mount(PresenterPage, { presentationId: PresentationId.make(Number(presentMatch[1])) }, app)
    }

    if (!isDashboardPath) {
      location.replace(DASHBOARD_PATH)
      return Layer.empty
    }

    return BrowserHost.mount(
      DashboardPage,
      {
        maybePresentationId: requestedPresentation(),
        newPresentation: takeNewPresentationParam()
      },
      app
    )
  })
).pipe(Layer.provide(Layer.mergeAll(FetchHttpClient.layer, devToolsLayer(), telemetryLayer())))

/**
 * The Effect UI devtools overlay, which also streams the message log to the
 * MCP server that `pnpm devtools` runs. Only the dev build (`pnpm dev` builds
 * with `--mode development`) includes it. Vite replaces `import.meta.env.MODE`
 * at build time, so a production build drops the import and ships no devtools.
 */
function devToolsLayer(): Layer.Layer<never> {
  if (import.meta.env.MODE !== "development") {
    return Layer.empty
  }

  return Layer.unwrap(
    Effect.promise(() => import("@effect/ui-devtools")).pipe(
      Effect.map(({ DevTools }) => DevTools.layer({ server: DEVTOOLS_SERVER }))
    )
  )
}

/**
 * Exports traces, logs and metrics to the local Grafana stack (`Telemetry.ts`).
 * Like the devtools, only the dev build includes it. Build with
 * `VITE_TELEMETRY=off` to leave it out of the dev build too.
 */
function telemetryLayer(): Layer.Layer<never> {
  if (import.meta.env.MODE !== "development" || import.meta.env.VITE_TELEMETRY === "off") {
    return Layer.empty
  }

  return Layer.unwrap(
    Effect.promise(() => import("./Telemetry.ts")).pipe(Effect.map(({ TelemetryLayer }) => TelemetryLayer))
  )
}

/** The Presentation the Dashboard URL asks for (`?presentation=<id>`), if it names one. */
function requestedPresentation(): Option.Option<PresentationId> {
  const id = Number(new URLSearchParams(location.search).get(PRESENTATION_PARAM))

  return Number.isSafeInteger(id) && id > 0 ? Option.some(PresentationId.make(id)) : Option.none()
}

/**
 * Whether the Dashboard URL asks for the New Presentation dialog (`?new`).
 * Drops the parameter from the address bar, so reloading doesn't reopen it.
 */
function takeNewPresentationParam(): boolean {
  const params = new URLSearchParams(location.search)

  if (!params.has(NEW_PRESENTATION_PARAM)) {
    return false
  }

  params.delete(NEW_PRESENTATION_PARAM)
  const search = params.toString()
  history.replaceState(null, "", `${location.pathname}${search === "" ? "" : `?${search}`}${location.hash}`)

  return true
}

/**
 * The join URL is `/join?code=<Join Code>`. With a code, joins (setting the
 * Participant cookie) and drops the code from the address bar, so reloading
 * later reuses the cookie. Returns true when the code was wrong or the request
 * failed. Without a code, the existing cookie decides. The `web.join` span
 * records why joining failed as `workshop.outcome`, never the code.
 */
const joinWithCodeFromUrl = Effect.gen(function* () {
  const code = new URLSearchParams(location.search).get("code")
  if (code === null) {
    return false
  }

  const client = yield* makeApiClient
  const joined = yield* client.participant.join({ payload: { joinCode: code } }).pipe(
    withOutcome,
    Effect.as(true),
    Effect.orElseSucceed(() => false),
    Effect.withSpan("web.join")
  )

  if (joined) {
    history.replaceState(null, "", JOIN_PATH)
  }

  return !joined
})

// Last, so everything above is defined before the app starts running.
Layer.launch(Main).pipe(Effect.runFork)
