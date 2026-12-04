/**
 * Fills a running `pnpm dev` app with a Presentation of Polls and answers
 * from made-up Participants, so every screen has something to show.
 *
 *   pnpm seed                      # http://localhost:1337
 *   WORKSHOP_URL=http://… pnpm seed
 *
 * Running it again replaces the seeded Presentation. The made-up Participants
 * stay; remove them on the Participants page if they get in the way.
 */
import { NodeRuntime } from "@effect/platform-node"
import {
  Api,
  type Poll,
  PRESENTATION_PARAM,
  type ResponseInput,
  STAND_IN_FACILITATOR_HEADER
} from "@workshop/domain"
import { Array, Config, Console, Effect } from "effect"
import {
  Cookies,
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse
} from "effect/http"
import { HttpApiClient } from "effect/http-api"

const TITLE = "Seeded: Effect Days demo"
const FACILITATOR_EMAIL = "seed@localhost"
const CONCURRENCY = 8

type Tally = ReadonlyArray<readonly [answer: string, count: number]>

type PollSeed =
  & { readonly question: string; readonly hiddenResults?: boolean }
  & (
    | { readonly kind: "multipleChoice"; readonly options: Tally }
    | { readonly kind: "wordCloud"; readonly entries: Tally }
  )

const POLLS: ReadonlyArray<PollSeed> = [
  {
    kind: "multipleChoice",
    question: "Which Effect feature do you reach for first?",
    options: [
      ["Effect.gen", 9],
      ["Schema", 14],
      ["Layers & services", 6],
      ["Streams", 4]
    ]
  },
  {
    kind: "wordCloud",
    question: "One word for how Effect feels today?",
    entries: [
      ["composable", 12],
      ["typed", 8],
      ["powerful", 6],
      ["elegant", 5],
      ["verbose", 4],
      ["fun", 3],
      ["safe", 3],
      ["magic", 2],
      ["steep", 2],
      ["cozy", 1],
      ["solid", 1]
    ]
  },
  {
    kind: "multipleChoice",
    question: "How long have you been using Effect?",
    hiddenResults: true,
    options: [
      ["Not yet", 7],
      ["Under 6 months", 12],
      ["6–12 months", 9],
      ["1–2 years", 6],
      ["Over 2 years", 3]
    ]
  },
  {
    kind: "wordCloud",
    question: "What should the next workshop cover?",
    hiddenResults: true,
    entries: [
      ["cluster", 6],
      ["workflows", 5],
      ["ai", 4],
      ["sql", 3],
      ["testing", 3],
      ["rpc", 2]
    ]
  },
  // Unanswered, to try answering from a phone.
  {
    kind: "multipleChoice",
    question: "Tabs or spaces?",
    options: [["Tabs", 0], ["Spaces", 0], ["Whatever dprint says", 0]]
  },
  {
    kind: "wordCloud",
    question: "Describe your stack in one word",
    entries: []
  }
]

const total = (tally: Tally) => tally.reduce((sum, [, count]) => sum + count, 0)

const tallyOf = (seed: PollSeed): Tally =>
  seed.kind === "multipleChoice" ? seed.options : seed.entries

const PARTICIPANTS = Math.max(...POLLS.map((seed) => total(tallyOf(seed))))

const seed = Effect.gen(function*() {
  const baseUrl = yield* Config.String("WORKSHOP_URL").pipe(
    Config.withDefault("http://localhost:1337")
  )
  const http = yield* HttpClient.HttpClient
  const facilitator = yield* HttpApiClient.make(Api, {
    baseUrl,
    transformClient: HttpClient.mapRequest(
      HttpClientRequest.setHeader(
        STAND_IN_FACILITATOR_HEADER,
        FACILITATOR_EMAIL
      )
    )
  }).pipe(Effect.map((client) => client.facilitator))

  const existing = yield* facilitator.listPresentations()
  yield* Effect.forEach(
    existing.filter((presentation) => presentation.title === TITLE),
    (presentation) =>
      facilitator.deletePresentation({
        params: { presentationId: presentation.id }
      }),
    { discard: true }
  )

  const presentation = yield* facilitator.createPresentation({
    payload: { title: TITLE }
  })
  const presentationId = presentation.id
  const polls = yield* Effect.forEach(POLLS, (seed) =>
    Effect.gen(function*() {
      const poll = seed.kind === "multipleChoice"
        ? yield* facilitator.addMultipleChoicePoll({
          params: { presentationId },
          payload: {
            question: seed.question,
            options: seed.options.map(([label]) => label)
          }
        })
        : yield* facilitator.addWordCloudPoll({
          params: { presentationId },
          payload: { question: seed.question }
        })
      if (seed.hiddenResults === true) {
        yield* facilitator.setHiddenResults({
          params: { pollId: poll.id },
          payload: { hiddenResults: true }
        })
      }
      return { seed, poll }
    }))

  const { joinCode } = yield* facilitator.getPresenter({
    params: { presentationId }
  })

  // A Participant is a cookie. It is `Secure`, which a cookie jar won't send
  // back over http://localhost, so pass it on by hand.
  const participants = yield* Effect.forEach(
    Array.range(1, PARTICIPANTS),
    () =>
      Effect.gen(function*() {
        const joined = yield* HttpClientRequest.post(
          `${baseUrl}/api/participant/join`
        ).pipe(
          HttpClientRequest.bodyJsonUnsafe({ joinCode }),
          http.execute,
          Effect.flatMap(HttpClientResponse.filterStatusOk)
        )
        const cookie = Cookies.toCookieHeader(joined.cookies)
        const client = yield* HttpApiClient.make(Api, {
          baseUrl,
          transformClient: HttpClient.mapRequest(
            HttpClientRequest.setHeader("cookie", cookie)
          )
        })
        return client.participant
      }),
    { concurrency: CONCURRENCY }
  )

  for (const { poll, seed } of polls) {
    const answers = answersFor(seed, poll)
    if (answers.length === 0) continue

    yield* facilitator.activatePoll({ params: { pollId: poll.id } })
    yield* Effect.forEach(
      Array.zip(participants, answers),
      ([participant, payload]) =>
        participant.respond({ params: { pollId: poll.id }, payload }),
      { concurrency: CONCURRENCY, discard: true }
    )
    yield* facilitator.closePoll({ params: { pollId: poll.id } })
    yield* Console.log(
      `  ${poll.question}: ${answers.length} answers${
        seed.hiddenResults === true ? " (results hidden)" : ""
      }`
    )
  }

  yield* Console.log(
    [
      "",
      `Seeded "${TITLE}" with ${polls.length} Polls and ${PARTICIPANTS} Participants.`,
      `  Dashboard: ${baseUrl}/dashboard?${PRESENTATION_PARAM}=${presentationId}`,
      `  Present:   ${baseUrl}/dashboard/presentations/${presentationId}/present`,
      `  Join:      ${baseUrl}/join?code=${encodeURIComponent(joinCode)}`,
      "No Poll is left active: start one from the Dashboard or the presenter screen."
    ].join("\n")
  )
})

// `Array.replicate` returns at least one copy, so a count of 0 is skipped.
const copies = <A>(a: A, count: number): Array<A> =>
  count > 0 ? Array.replicate(a, count) : []

function answersFor(
  seed: PollSeed,
  poll: Poll
): ReadonlyArray<ResponseInput> {
  if (seed.kind === "wordCloud") {
    return seed.entries.flatMap(([text, count]) => copies({ text }, count))
  }

  return seed.options.flatMap(([label, count]) => {
    const option = poll.options.find((option) => option.label === label)
    return option === undefined
      ? []
      : copies({ optionId: option.id }, count)
  })
}

seed.pipe(Effect.provide(FetchHttpClient.layer), NodeRuntime.runMain)
