// No Docker or Node imports: the Worker bundles this module.
import { Array, Config, Context, Effect, Option, Redacted } from "effect"

export interface OtlpTarget {
  readonly endpoint: string
  readonly headers: Option.Option<Redacted.Redacted>
}

export const OtlpTarget: Config.Config<Option.Option<OtlpTarget>> = Config.all({
  endpoint: Config.option(Config.String("OTEL_EXPORTER_OTLP_ENDPOINT")),
  headers: Config.option(Config.Redacted("OTEL_EXPORTER_OTLP_HEADERS"))
}).pipe(
  Config.map(({ endpoint, headers }) =>
    Option.map(
      Option.filter(
        Option.map(endpoint, (value) => value.trim()),
        (value) => value !== ""
      ),
      (value): OtlpTarget => ({
        endpoint: value,
        headers: Option.filter(headers, (value) =>
          Redacted.value(value).trim() !== "")
      })
    )
  )
)

export const headersOf = (target: OtlpTarget): Record<string, string> =>
  Option.match(target.headers, {
    onNone: () => ({}),
    onSome: (headers) =>
      Object.fromEntries(
        Array.getSomes(
          Array.map(Redacted.value(headers).split(","), parseHeader)
        )
      )
  })

const parseHeader = (
  entry: string
): Option.Option<readonly [string, string]> => {
  const eq = entry.indexOf("=")
  const key = entry.slice(0, eq).trim()
  if (eq === -1 || key === "") {
    return Option.none()
  }

  const value = entry.slice(eq + 1).trim()
  try {
    return Option.some([key, decodeURIComponent(value)])
  } catch {
    return Option.some([key, value])
  }
}

export const LocalCollector = Context.Reference<Option.Option<string>>(
  "workshop/OtlpConfig/LocalCollector",
  {
    defaultValue: () => Option.none()
  }
)

export const envBindings = Effect.gen(function*() {
  const maybeConfigured = yield* OtlpTarget
  const maybeLocal = yield* LocalCollector

  const maybeTarget = Option.orElse(
    maybeConfigured,
    () =>
      Option.map(
        maybeLocal,
        (endpoint): OtlpTarget => ({ endpoint, headers: Option.none() })
      )
  )
  if (Option.isNone(maybeTarget)) {
    return {}
  }

  const target = maybeTarget.value

  return {
    OTEL_EXPORTER_OTLP_ENDPOINT: target.endpoint,
    ...(Option.isSome(target.headers)
      ? { OTEL_EXPORTER_OTLP_HEADERS: target.headers.value }
      : {})
  }
})
