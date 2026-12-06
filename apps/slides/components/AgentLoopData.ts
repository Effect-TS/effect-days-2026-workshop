// The three gcx queries the agent runs in Exercise 2, and what they print. The commands
// are the handout's (docs/workshops/afternoon/exercises/2-telemetry.md). The output has
// the shape gcx 1.8.0 (`-o table`) printed against exercise/2-telemetry-solution under
// pnpm dev; the numbers, ids, timestamps and Poll are illustrative.
//
// Text marked «cls|text» is highlighted: `ok` and `bad` for the two counters, `id` for the
// trace id that links the trace to its logs, `dup` for what repeats in the logs.

export type Segment = { readonly text: string; readonly cls?: string }

export const TRACE_ID = "7c1e0a9d4f2b48e1a3d5f60b9e2c4a17"

export const panes = [
  {
    kind: "metric",
    lang: "PromQL",
    finding: "8 received for 4 closed",
    command: [
      "gcx metrics query -o table \\",
      "    'sum by (__name__) (last_over_time(",
      `      {__name__=~"workshop_(timed_polls_closed|webhook_received)_total"}[30m]))'`
    ],
    output: [
      "VALUE  TIMESTAMP             SERIES",
      `«ok|4»      2026-12-04T14:31:05Z  {__name__="workshop_timed_polls_closed_total"}`,
      `«bad|8»      2026-12-04T14:31:05Z  {__name__="workshop_webhook_received_total"}`
    ]
  },
  {
    kind: "trace",
    lang: "TraceQL",
    finding: "failed deliveries that arrived",
    command: [
      "gcx traces query --since 30m -o table \\",
      `    '{ name = "ResultsSink.deliver" && status = error } >> { name = "POST /api/dev/webhook" }'`
    ],
    output: [
      "TRACE_ID                          SERVICE   NAME           DURATION  START",
      `«id|${TRACE_ID}»  workshop  PollTimer.run  12.06s    2026-12-04T14:28:39Z`,
      "3f9b2d71c0e84a5b9d1e6a2f8c7b0e54  workshop  PollTimer.run  12.06s    2026-12-04T14:26:12Z",
      "b80e6c2a94d1473f8e05a1c9d6f2b3e7  workshop  PollTimer.run  12.09s    2026-12-04T14:23:47Z",
      "d25a7f0e1c3b4896a7e2f4d0c9b1a685  workshop  PollTimer.run  12.07s    2026-12-04T14:21:05Z"
    ]
  },
  {
    kind: "log",
    lang: "LogQL",
    finding: "the same results, stored twice",
    command: [
      "gcx logs query --since 30m -o table \\",
      `    '{service_name="workshop"} | trace_id="«id|${TRACE_ID}»"'`
    ],
    output: [
      "TIME                      LEVEL  MESSAGE",
      `2026-12-04T14:28:53.012Z  info   Webhook stored «dup|Poll 7 "Tabs or spaces?": Tabs: 12, Spaces: 5 (total 17)»`,
      `2026-12-04T14:28:51.009Z  info   Webhook stored «dup|Poll 7 "Tabs or spaces?": Tabs: 12, Spaces: 5 (total 17)»`
    ]
  }
] as const

export const segments = (line: string): ReadonlyArray<Segment> =>
  line
    .split(/(«[a-z]+\|[^»]*»)/)
    .filter((part) => part !== "")
    .map((part) => {
      const match = /^«([a-z]+)\|([^»]*)»$/.exec(part)
      return match === null ? { text: part } : { text: match[2], cls: match[1] }
    })
