// The app's layers, for the "swap the seams" slide. The middle runs for real in every
// environment; each edge has a production and a test layer. Production comes from
// WorkshopObject.ts, FacilitatorIdentity.ts and WorkshopConfig.ts; test comes from
// test/TestApp.ts.
export const middle = [
  "ApiLayer",
  "LiveStreams",
  "PresenterTokens",
  "WorkshopRoom"
] as const

export interface Edge {
  readonly seam: string
  readonly production: string
  readonly test: string
}

export const edges: ReadonlyArray<Edge> = [
  {
    seam: "SqlClient",
    production: "Durable Object SQLite",
    test: "SQLite :memory:"
  },
  {
    seam: "FacilitatorIdentity",
    production: "Cloudflare Access",
    test: "Stand-in header"
  },
  {
    seam: "WorkshopConfig",
    production: "Deployed secrets",
    test: "Test config"
  }
]

// One colour per environment.
export const envColor = {
  production: "#60a5fa",
  test: "var(--brand)"
} as const
