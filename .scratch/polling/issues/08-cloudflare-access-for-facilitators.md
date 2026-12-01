# 08: Cloudflare Access for Facilitators

**What to build:** In production, only the two Facilitators can reach the Dashboard, the Presenter View and the Facilitator API. They sign in through Cloudflare Access with an email one-time PIN. The Worker verifies the Access JWT to identify the Facilitator. Local dev and tests keep the stand-in identity. See the spec's Identity and Config sections, and ADR 0004.

**Blocked by:** 01

**Status:** resolved

- [x] The Alchemy stack provisions an Access Application covering the Dashboard paths (including the Presenter View) and the Facilitator API paths, with a policy allowing the two Facilitator emails from config through email one-time PIN; public and Participant paths stay open
- [x] The production Facilitator identity verifies the `Cf-Access-Jwt-Assertion` JWT against the team's published keys and the application audience, and reads the email
- [x] The stand-in identity is only used in dev and tests, never in the deployed Worker
- [x] Access sessions last the whole day
- [x] Tests sign JWTs with a locally generated key pair and cover valid, expired, wrong-audience and bad-signature tokens, plus a Participant being rejected from Facilitator endpoints
- [ ] Checked after deploying: signing in with a Facilitator email works and any other email is refused

## Comments

**JWT verification: `effect/jose` (effect 4.1.7).** `FacilitatorIdentity.layerCloudflareAccess` uses `Jwt.verifyWithKeySet` with RS256, the application audience, issuer `https://<team domain>` and a required `exp`, and reads `email`. In production the key set is `Jwks.layerRemote` on `https://<team domain>/cdn-cgi/access/certs` (fetched lazily, cached 10 minutes, redirects refused). Tests use `Jwks.layerLocal` with a key pair from `Jwk.generateKeyPair` (`test/TestAccess.ts`). Verification runs in the Durable Object (inside `ApiLayer`), not the Worker, since the Worker only forwards `/api/*`; both are the same script and env.

**Choosing the identity.** `FacilitatorIdentity.layer` reads config: `ALCHEMY_DEV=true` gives the stand-in, otherwise Access, needing `CLOUDFLARE_ACCESS_TEAM_DOMAIN` and `CLOUDFLARE_ACCESS_AUD`. Missing Access config is a defect, so the API fails closed (500), never open. The Durable Object reads these from the Worker's env through `Cloudflare.WorkerConfigProvider()`. The Worker binds `ALCHEMY_DEV` (Alchemy's own config: true only under `alchemy dev`). When deploying, `protectFacilitatorPaths` (`src/server/FacilitatorAccess.ts`, called from `alchemy.run.ts`) creates the Access Application and adds the team domain and the application's `aud` to the Worker as plain-text bindings. Under `alchemy dev` it creates nothing.

**Access application.** A `self_hosted` application with public destinations `workshop.effect.website/dashboard` and `workshop.effect.website/api/facilitator`, an inline allow policy with one `email` rule per address in `FACILITATOR_EMAILS` (comma separated), the account's one-time PIN identity provider (`Cloudflare.Access.IdentityProvider` with `type: "onetimepin"`, which Alchemy adopts if it exists), `autoRedirectToIdentity`, and 24-hour sessions on the application and the policy. The Dashboard moved from `/` to `/dashboard` so Access can cover it by path; the Results page was already at `/dashboard/polls/:id/results`. `/join` (Participant View) and `/api/participant`, `/api/results` stay open; any other page path redirects to `/dashboard`. The Presenter View must live under `/dashboard` (ticket 04).

**Checked locally:** `pnpm dev` plans no Access resources, the stand-in header gets `200` on `/api/facilitator/presentations`, and no header gets `401`.

**Left for a human (not done: no deploy was allowed):**
- Add `FACILITATOR_EMAILS` and `CLOUDFLARE_ACCESS_TEAM_DOMAIN` to Infisical `prod`, and give the deploy API token Access edit permissions (applications and policies, identity providers).
- Deploy, then check that signing in at `/dashboard` with a Facilitator email works and any other email is refused, that `/api/facilitator/presentations` without Access is redirected/refused, and that `/` and other Participant paths stay open.
- Not verified without a deploy: that `worker.bind` plain-text bindings and the `ALCHEMY_DEV` env binding reach the Durable Object as expected in production (they do under `alchemy dev`), and that the team's Access JWTs carry `iss: https://<team domain>`.

