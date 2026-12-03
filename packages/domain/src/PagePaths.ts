/**
 * The app's page paths, in one place. Facilitator pages sit under
 * `DASHBOARD_PATH`, the prefix Cloudflare Access guards. Participants join at
 * `JOIN_PATH`. Embeds (public, frameable) sit under `EMBED_PAGE_PREFIX`.
 */
import type { PollId, PresentationId } from "./Polling.ts"

export const DASHBOARD_PATH = "/dashboard"

/** The search parameter that picks the Dashboard's Presentation. */
export const PRESENTATION_PARAM = "presentation"

/** The search parameter that opens the Dashboard's New Presentation dialog. */
export const NEW_PRESENTATION_PARAM = "new"

/** The Dashboard with the New Presentation dialog open. */
export const NEW_PRESENTATION_PATH = `${DASHBOARD_PATH}?${NEW_PRESENTATION_PARAM}`

/** The Dashboard showing one Presentation and its Polls. */
export const presentationPath = (presentationId: PresentationId) =>
  `${DASHBOARD_PATH}?${PRESENTATION_PARAM}=${presentationId}`

/** The Dashboard page listing Participants. */
export const PARTICIPANTS_PATH = `${DASHBOARD_PATH}/participants`

/** The Dashboard page for Embed Keys. */
export const EMBED_KEYS_PATH = `${DASHBOARD_PATH}/embed-keys`

/** The full-screen Presenter View of one Presentation. */
export const presentPath = (presentationId: PresentationId) =>
  `${DASHBOARD_PATH}/presentations/${presentationId}/present`

/** The Dashboard's results page for one Poll. */
export const resultsPath = (pollId: PollId) => `${DASHBOARD_PATH}/polls/${pollId}/results`

export const JOIN_PATH = "/join"

/** The URL behind the Presenter View's QR code: joining with the Join Code. */
export const joinUrl = (appUrl: string, joinCode: string) =>
  `${appUrl}${JOIN_PATH}?code=${encodeURIComponent(joinCode)}`

/** Path prefix of the Embed pages, served with `Content-Security-Policy: frame-ancestors *`. */
export const EMBED_PAGE_PREFIX = "/embed/"

/** The public Embed page for a Poll. It may be framed by any site. */
export const embedPath = (pollId: PollId) => `${EMBED_PAGE_PREFIX}polls/${pollId}`

/** The Embed page that renders the Workshop's join QR code when given an Embed Key. */
export const EMBED_JOIN_PATH = `${EMBED_PAGE_PREFIX}join`
