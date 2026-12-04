/**
 * Starts a Timed Poll on a running `pnpm dev` app, as a Facilitator would,
 * then waits for it to close and says where its telemetry is.
 *
 *   pnpm timed-poll                 # a 10-second Timed Poll
 *   pnpm timed-poll --seconds 30
 *   pnpm timed-poll --evict         # evicts the Durable Object halfway through
 *   pnpm timed-poll --new-poll      # adds a new Poll instead of reusing the first
 *   WORKSHOP_URL=http://… pnpm timed-poll
 *
 * It runs on a Poll of its own, in a Presentation it creates the first time,
 * and reuses that Poll on later runs unless `--new-poll` is passed.
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import {
  Api,
  PRESENTATION_PARAM,
  STAND_IN_FACILITATOR_HEADER,
  TimedPollSeconds
} from "@workshop/domain"
import { Config, Console, Effect } from "effect"
import { Command, Flag } from "effect/cli"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"

const TITLE = "Timed Polls"
const QUESTION = "Will this Poll close on time?"
const FACILITATOR_EMAIL = "timed-poll@localhost"

// The run delivers after the time limit; a retried delivery takes a few
// seconds more.
const DELIVERY_SLACK_SECONDS = 5

const timedPoll = Command.make(
  "timed-poll",
  {
    seconds: Flag.Int("seconds").pipe(
      Flag.withDescription("How long the Poll stays active"),
      Flag.withSchema(TimedPollSeconds),
      Flag.withDefault(10)
    ),
    evict: Flag.Boolean("evict").pipe(
      Flag.withDescription(
        "Evict the Durable Object halfway through, through POST /api/dev/evict"
      ),
      Flag.withDefault(false)
    ),
    newPoll: Flag.Boolean("new-poll").pipe(
      Flag.withDescription(
        "Add a new Poll for this run instead of reusing the first one"
      ),
      Flag.withDefault(false)
    )
  },
  Effect.fn(function*({ seconds, evict, newPoll }) {
    const baseUrl = yield* Config.String("WORKSHOP_URL").pipe(
      Config.withDefault("http://localhost:1337")
    )
    const client = yield* HttpApiClient.make(Api, {
      baseUrl,
      transformClient: HttpClient.mapRequest(
        HttpClientRequest.setHeader(
          STAND_IN_FACILITATOR_HEADER,
          FACILITATOR_EMAIL
        )
      )
    })

    const presentations = yield* client.facilitator.listPresentations()
    const existing = presentations.find((presentation) =>
      presentation.title === TITLE
    )
    const presentationId = existing === undefined
      ? (yield* client.facilitator.createPresentation({
        payload: { title: TITLE }
      })).id
      : existing.id
    const reused = newPoll ? undefined : existing?.polls[0]
    const poll = reused ?? (yield* client.facilitator.addMultipleChoicePoll({
      params: { presentationId },
      payload: { question: QUESTION, options: ["Yes", "No"] }
    }))

    yield* client.facilitator.startTimedPoll({
      params: { pollId: poll.id },
      payload: { seconds }
    })
    yield* Console.log(
      `Started a ${seconds}-second Timed Poll on Poll ${poll.id} ("${poll.question}").`
    )

    if (evict) {
      yield* Effect.sleep(`${seconds / 2} seconds`)
      yield* client.dev.evict()
      yield* Console.log(
        `Evicted the Durable Object after ${seconds / 2} seconds.`
      )
      yield* Effect.sleep(`${seconds / 2 + DELIVERY_SLACK_SECONDS} seconds`)
    } else {
      yield* Effect.sleep(`${seconds + DELIVERY_SLACK_SECONDS} seconds`)
    }

    const results = yield* client.results.getResults({
      params: { pollId: poll.id }
    })
    yield* Console.log(
      [
        results.status === "closed"
          ? `Poll ${poll.id} closed.`
          : `Poll ${poll.id} is still ${results.status}: the run never finished.`,
        `  Dashboard: ${baseUrl}/dashboard?${PRESENTATION_PARAM}=${poll.presentationId}`,
        "  Grafana:   http://localhost:3000/explore",
        "Telemetry: see the gcx queries in your exercise handout under docs/workshops/afternoon/exercises/."
      ].join("\n")
    )
  })
)

timedPoll.pipe(
  Command.run({ version: "1.0.0" }),
  // Untraced, so its requests send no `traceparent`: each one starts its own
  // trace in the app instead of hanging off a span nobody exports.
  Effect.withTracerEnabled(false),
  Effect.provide([FetchHttpClient.layer, NodeServices.layer]),
  NodeRuntime.runMain
)
