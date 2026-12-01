# 09: Embed and Embed Keys

**What to build:** Every Poll has a public Embed page showing its live results, made to sit in an iframe. Facilitators can create Embed Keys on the Dashboard (shown once), see and revoke them, and keys expire 24 hours after creation. An Embed that receives an activate or close message from its parent window, carrying a valid Embed Key, makes its Poll the Active Poll or closes it. See the spec's Identity, Screens and HTTP API sections, and ADR 0005.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] The Embed page shows one Poll's live results, read-only, needs no sign-in or cookie, and sends `Content-Security-Policy: frame-ancestors *`; other pages keep default framing
- [ ] Facilitators can create an Embed Key (the plain key is shown once and only its hash is stored), list keys, and revoke them
- [ ] Embed control endpoints activate or close a Poll for a request bearing a valid key, and reject missing, unknown, expired or revoked keys
- [ ] The Embed listens for activate and close messages from its parent window and calls Embed control with the key from the message
- [ ] Tests cover creating a key, using it, expiry (with `TestClock`), revocation and rejection of bad keys
- [ ] Checked by embedding the page in an iframe on another local origin
