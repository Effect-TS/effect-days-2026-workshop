# 06: GitHub and Google sign-in on the live app

**What to build:**
- **Live sign-in:** on the deployed app, attendees register and sign in with GitHub or Google instead of email codes. Locally, the app keeps using email codes. Switching between the two is a single Layer swap, and every other part of the code is shared (see ADR-0001).
- **Verified email:** GitHub asks for the scope that gives a verified email, so **Facilitators** are recognised the same way as locally.
- **Join Code:** it survives the OAuth round trip, so **Registration** through the Join URL works with both providers.
- **Wording:** the sign-in page and Settings page tell people to use the same **Sign-in Method** every time.
- **Deployment:** Alchemy sets up the OAuth client credentials and Yielded Auth keys as Cloudflare secrets.

**Blocked by:** 03: Facilitators and Open/Closed Registration

**Status:** ready-for-agent

- [ ] The live app offers GitHub and Google sign-in, and the local app offers email codes, chosen by a single Layer
- [ ] The Join Code survives the OAuth redirect for both providers
- [ ] GitHub sign-in gets a verified email
- [ ] Secrets are provisioned through Alchemy, and none are committed
- [ ] The sign-in and Settings pages tell people to use the same Sign-in Method every time
- [ ] Checked by hand on the deployed app: a new attendee registers with GitHub, another registers with Google, and a Facilitator is recognised through GitHub
- [ ] No automated tests against real OAuth providers (see ADR-0001). The existing HTTP API tests still pass with the local Layer
- [ ] The README explains how to create the GitHub and Google OAuth apps and set the secrets
