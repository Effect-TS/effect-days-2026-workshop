import { HttpApiClient } from "effect/http-api"
import { Api } from "@workshop/domain"

/** The typed client for the workshop HTTP API, served from the same origin as the page. */
export const makeApiClient = HttpApiClient.make(Api, { baseUrl: location.origin })
