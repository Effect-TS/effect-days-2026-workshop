/**
 * Where telemetry is exported: the standard `OTEL_EXPORTER_OTLP_ENDPOINT` and
 * `OTEL_EXPORTER_OTLP_HEADERS`, read in one place.
 *
 * At deploy time, `alchemy.run.ts` and `LocalTelemetry.ts` read them from the
 * environment (`.env` under `alchemy dev`, Infisical in production) and
 * {@link envBindings} binds them onto the Worker. At runtime the Worker reads
 * them back from its env for the browser OTLP relay's status probe; Alchemy
 * reads the same bindings to build its exporters.
 *
 * No Docker or Node imports: the Worker bundles this module.
 */
import { Array, Config, Context, Effect, Option, Redacted } from "effect"

/** An OTLP/HTTP collector: its base URL and the headers to send it (`key=value,...`, values URL-encoded). */
export interface OtlpTarget {
  readonly endpoint: string
  readonly headers: Option.Option<Redacted.Redacted>
}

/**
 * The configured collector, or none when `OTEL_EXPORTER_OTLP_ENDPOINT` is
 * unset or blank. Blank headers count as unset.
 */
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

/** A target's headers as a record, parsed as the OTLP exporters parse `OTEL_EXPORTER_OTLP_HEADERS`. */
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

/** One `key=value` entry of `OTEL_EXPORTER_OTLP_HEADERS`, its value URL-decoded when it can be; none without a key. */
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

/**
 * The OTLP endpoint of the telemetry stack `alchemy dev` started
 * (`LocalTelemetry.ts`), if any. Deploy time only: `alchemy.run.ts` provides
 * it to the Worker's declaration.
 */
export const LocalCollector = Context.Reference<Option.Option<string>>(
  "workshop/OtlpConfig/LocalCollector",
  {
    defaultValue: () => Option.none()
  }
)

/**
 * The telemetry entries of the Worker's env, at deploy time: the configured
 * {@link OtlpTarget}, else the local stack's endpoint. With neither, nothing
 * is bound, so production gets no telemetry unless one is configured.
 * Headers are bound as a secret.
 */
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
