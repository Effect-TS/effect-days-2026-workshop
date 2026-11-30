/**
 * The HTTP API definition. It is shared by the server, which implements it,
 * and by the browser and the tests, which call it through a typed client.
 */
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

export class Workshop extends Schema.Class<Workshop>("Workshop")({
  name: Schema.String
}) {}

export class WorkshopApi extends HttpApiGroup.make("workshop").add(
  HttpApiEndpoint.get("get", "/api/workshop", { success: Workshop })
) {}

export class Api extends HttpApi.make("workshop").add(WorkshopApi) {}
