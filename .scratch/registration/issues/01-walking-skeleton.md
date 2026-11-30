# 01: Walking skeleton (local and on Cloudflare)

**What to build:** the smallest full-stack Effect app that proves the toolchain works. It has:
- an Effect `HttpApi` with one trivial endpoint;
- an Effect UI page that calls that endpoint and shows the result.

It runs locally on the developer's machine with SQLite, and deploys to Cloudflare through Alchemy as a Worker with a D1 database. Both run behind the same Effect SQL interface. There's also a test harness that runs the real API Layer in-process against in-memory SQLite, at the HTTP API level, which is the seam every later ticket tests through. See `.scratch/registration/spec.md`, "Testing Decisions".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One command starts the app locally, and the page shows data from the API
- [ ] One command deploys the app to Cloudflare with Alchemy, and the deployed page shows data from the API, read from D1
- [ ] The endpoint does at least one SQL round trip, so SQLite and D1 are both exercised
- [ ] One passing test calls the endpoint through the HTTP API harness
- [ ] `pnpm check` passes
- [ ] The README explains how to run locally, deploy and test
