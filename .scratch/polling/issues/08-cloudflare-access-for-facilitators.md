# 08: Cloudflare Access for Facilitators

**What to build:** In production, only the two Facilitators can reach the Dashboard, the Presenter View and the Facilitator API. They sign in through Cloudflare Access with an email one-time PIN. The Worker verifies the Access JWT to identify the Facilitator. Local dev and tests keep the stand-in identity. See the spec's Identity and Config sections, and ADR 0004.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The Alchemy stack provisions an Access Application covering the Dashboard paths (including the Presenter View) and the Facilitator API paths, with a policy allowing the two Facilitator emails from config through email one-time PIN; public and Participant paths stay open
- [ ] The production Facilitator identity verifies the `Cf-Access-Jwt-Assertion` JWT against the team's published keys and the application audience, and reads the email
- [ ] The stand-in identity is only used in dev and tests, never in the deployed Worker
- [ ] Access sessions last the whole day
- [ ] Tests sign JWTs with a locally generated key pair and cover valid, expired, wrong-audience and bad-signature tokens, plus a Participant being rejected from Facilitator endpoints
- [ ] Checked after deploying: signing in with a Facilitator email works and any other email is refused
