# 04: Join Screen for the projector

**What to build:** a **Facilitator** puts the **Join Screen** on the projector. It shows:
- the Join URL (`<origin>/?code=<JOIN_CODE>`) in large readable text;
- a QR code for that URL, generated in the browser;
- a count of registered **Participants** that updates as people register, by polling every few seconds.

While **Registration** is closed, the screen hides the QR code and URL and says "Registration is closed".

**Blocked by:** 03: Facilitators and Open/Closed Registration

**Status:** ready-for-agent

- [ ] The Join Screen shows the full Join URL in large text and a scannable QR code for the same URL
- [ ] Scanning the QR code on a phone opens the registration form with the Join Code pre-filled
- [ ] A Facilitator-only endpoint returns the Registration state, Join Code, and Participant count. Facilitators aren't counted
- [ ] The count on the Join Screen updates without a manual reload
- [ ] While Registration is closed, the QR code and URL are hidden and "Registration is closed" is shown
- [ ] HTTP API tests cover the registration status endpoint, including that it's Facilitator-only and excludes Facilitators
