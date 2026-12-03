import { assert, describe, it } from "@effect/vitest"
import { Data, Effect, Tracer } from "effect"
import {
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
  UrlParams
} from "effect/http"
import { redactedUrlParams, withOutcome } from "../src/web/telemetry/Spans.ts"

describe("Browser spans", () => {
  it.effect("client spans record the Join Code as REDACTED in url.full and url.query", () =>
    Effect.gen(function*() {
      const { spans, tracer } = recordingTracer()
      const client = HttpClient.make((request) =>
        Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(null, { status: 204 })
          )
        )
      )

      yield* client
        .execute(
          HttpClientRequest.get("http://localhost/join?code=hunter2&lang=en")
        )
        .pipe(
          Effect.provideService(
            UrlParams.CurrentRedactedNames,
            redactedUrlParams()
          ),
          Effect.withTracer(tracer)
        )

      const span = spans.find((span) => span.kind === "client")
      assert.isDefined(span)
      assert.strictEqual(
        span.attributes.get("url.full"),
        "http://localhost/join?code=REDACTED&lang=en"
      )
      assert.strictEqual(
        span.attributes.get("url.query"),
        "code=REDACTED&lang=en"
      )
      for (const value of span.attributes.values()) {
        assert.notInclude(String(value), "hunter2")
      }
    }))

  it.effect("records a failure's _tag, never its message, as workshop.outcome", () =>
    Effect.gen(function*() {
      const { spans, tracer } = recordingTracer()

      yield* Effect.fail(
        new InvalidJoinCode({ message: "hunter2 is not the Join Code" })
      ).pipe(
        withOutcome,
        Effect.withSpan("failing"),
        Effect.ignore,
        Effect.withTracer(tracer)
      )
      yield* Effect.void.pipe(
        withOutcome,
        Effect.withSpan("succeeding"),
        Effect.withTracer(tracer)
      )

      const outcome = (name: string) =>
        spans.find((span) => span.name === name)?.attributes.get(
          "workshop.outcome"
        )
      assert.strictEqual(outcome("failing"), "InvalidJoinCode")
      assert.strictEqual(outcome("succeeding"), "ok")
    }))
})

class InvalidJoinCode
  extends Data.TaggedError("InvalidJoinCode")<{ readonly message: string }>
{}

/** A tracer that keeps every span it starts. */
function recordingTracer() {
  const spans: Array<Tracer.NativeSpan> = []
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })
  return { spans, tracer }
}
