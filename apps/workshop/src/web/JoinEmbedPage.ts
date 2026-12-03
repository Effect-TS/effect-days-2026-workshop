import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Api, EmbedJoinMessage, type EmbedJoinResult, joinUrl } from "@workshop/domain"
import { Effect, Option, Queue, Schema, Stream } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { encodeQrMatrix } from "./QrCode.ts"
import { withOutcome } from "./Spans.ts"

const Model = Schema.Struct({
  joinCode: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String)
})
type Model = typeof Model.Type

const Message = UiSchema.TaggedEnum({
  LoadedJoinCode: { joinCode: Schema.String },
  FailedJoinCode: { error: Schema.String }
})

const decodeMessage = Schema.decodeUnknownOption(EmbedJoinMessage)

const loadJoinCode = Effect.fnUntraced(
  function* (embedKey: string) {
    const client = yield* HttpApiClient.make(Api, {
      baseUrl: location.origin,
      transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(embedKey))
    })
    return yield* client.embed.getJoinInfo()
  },
  withOutcome,
  Effect.withSpan("web.JoinEmbed.loadJoinInfo", { root: true })
)

const fromParent = (): Stream.Stream<typeof Message.Type, never, HttpClient.HttpClient> =>
  Stream.callback<{ readonly message: EmbedJoinMessage; readonly origin: string }>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const listener = (event: MessageEvent) => {
          if (event.source !== window.parent || window.parent === window) return
          const message = decodeMessage(event.data)
          if (Option.isSome(message)) {
            Queue.offerUnsafe(queue, { message: message.value, origin: event.origin })
          }
        }
        window.addEventListener("message", listener)
        return listener
      }),
      (listener) => Effect.sync(() => window.removeEventListener("message", listener))
    )
  ).pipe(
    Stream.mapEffect(({ message, origin }) =>
      loadJoinCode(message.embedKey).pipe(
        Effect.match({
          onSuccess: ({ joinCode }) => ({
            reply: { type: "workshop:result", request: "workshop:join-info", ok: true } satisfies EmbedJoinResult,
            event: Message.LoadedJoinCode({ joinCode })
          }),
          onFailure: (error) => {
            const text =
              error._tag === "Unauthorized"
                ? "The Embed Key is missing, expired or revoked."
                : "The Join Code couldn't be loaded."
            return {
              reply: {
                type: "workshop:result",
                request: "workshop:join-info",
                ok: false,
                error: text
              } satisfies EmbedJoinResult,
              event: Message.FailedJoinCode({ error: text })
            }
          }
        }),
        Effect.tap(({ reply }) =>
          Effect.sync(() => window.parent.postMessage(reply, origin === "null" ? "*" : origin))
        ),
        Effect.map(({ event }) => event)
      )
    )
  )

/**
 * The Join Embed (`/embed/join`): renders the Workshop's live join QR code in
 * a Slidev iframe once the parent posts a valid Embed Key (`EmbedJoinMessage`).
 * The join URL is printed under the QR code for anyone joining from a laptop.
 * Without a key, shows only the app origin so the Join Code is never exposed
 * in unauthenticated or published decks.
 */
export const JoinEmbedPage = Html.component({
  name: "JoinEmbedPage",
  model: Model,
  message: Message
}).make({
  init: (): Model => ({ joinCode: null, error: null }),
  update: (_$, message) => {
    switch (message._tag) {
      case "LoadedJoinCode":
        return { joinCode: message.joinCode, error: null }
      case "FailedJoinCode":
        return { joinCode: null, error: message.error }
    }
  },
  subscriptions: () => [Subscription.make("join-embed", "parent", fromParent)],
  view: (h, model) => {
    if (model.joinCode === null) {
      return h.div
        .class("embed-join embed-join-locked")
        .children(
          h.div.class("embed-join-placeholder").children(location.host),
          model.error !== null ? h.p.class("embed-error").children(model.error) : null
        )
    }

    const url = joinUrl(location.origin, model.joinCode)
    const qr = encodeQrMatrix(url)

    return h.div.class("embed-join").children(
      h.svg
        .class("embed-join-qr")
        .attrs({
          viewBox: `0 0 ${qr.size} ${qr.size}`,
          role: "img",
          "aria-label": `QR code for ${url}`,
          "shape-rendering": "crispEdges"
        })
        .children(
          h.rect.attrs({ width: String(qr.size), height: String(qr.size), fill: "#ffffff" }),
          h.path.attrs({ d: qr.cells.map(({ x, y }) => `M${x} ${y}h1v1h-1z`).join(""), fill: "#000000" })
        ),
      h.p.class("embed-join-url").children(url.replace(/^https?:\/\//, ""))
    )
  }
})
