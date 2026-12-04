import type { PollId, PresentationId } from "./Polling.ts"

export const DASHBOARD_PATH = "/dashboard"

export const PRESENTATION_PARAM = "presentation"

export const NEW_PRESENTATION_PARAM = "new"

export const NEW_PRESENTATION_PATH =
  `${DASHBOARD_PATH}?${NEW_PRESENTATION_PARAM}`

export const presentationPath = (presentationId: PresentationId) =>
  `${DASHBOARD_PATH}?${PRESENTATION_PARAM}=${presentationId}`

export const PARTICIPANTS_PATH = `${DASHBOARD_PATH}/participants`

export const PRESENTER_TOKENS_PATH = `${DASHBOARD_PATH}/presenter-tokens`

export const presentPath = (presentationId: PresentationId) =>
  `${DASHBOARD_PATH}/presentations/${presentationId}/present`

export const resultsPath = (pollId: PollId) =>
  `${DASHBOARD_PATH}/polls/${pollId}/results`

export const JOIN_PATH = "/join"

/** Where a Participant answers Polls once joined. */
export const POLL_PATH = "/poll"

export const joinUrl = (appUrl: string, joinCode: string) =>
  `${appUrl}${JOIN_PATH}?code=${encodeURIComponent(joinCode)}`
