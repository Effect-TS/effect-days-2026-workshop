# Cloudflare Access for Facilitators, anonymous Participants

**Facilitators** sign in through Cloudflare Access (email one-time PIN, policy limited to the two Facilitators' addresses), which protects `/dashboard/*`, the **Presenter View** and the Facilitator API by path; the Worker verifies the `Cf-Access-Jwt-Assertion` JWT. **Participants** are anonymous: opening the QR-code link with the **Join Code** gives the device a signed, HttpOnly cookie carrying a random Participant id that lasts 24 hours. Polling needs one **Response** per device, not per person, and results are aggregate only, so neither group needs an account, an email sender, or a session store of ours.

## Considered Options

- **Display Name sessions with Transfer Codes and a Facilitator Secret (the old ADR 0002).** Built for registration and code exercises across devices, which this app no longer does.
- **Yielded Auth email codes for everyone.** Sign-in emails for ~80 phones at once, request-binding cookies that break when a mail app opens a different browser, and D1, Email Service and rate limits behind one venue IP. Too much for a polling app.
- **Yielded Auth for Facilitators only.** Workable, but Access gives the same email sign-in for two people with no auth code, storage or email setup of ours. Yielded Auth remains the plan if **Participants** later need to sign in, and that sign-in can claim the device's Participant id.

## Consequences

- One person with two devices can respond twice. Accepted: results are aggregate, and the audience is ~80 people in one room.
- Local dev has no Access in front of it, so it uses a stand-in Facilitator identity that only exists in dev.
