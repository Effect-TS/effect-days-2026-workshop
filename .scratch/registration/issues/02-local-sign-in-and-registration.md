# 02: Registration, sessions, and Transfer Codes

**What to build:**
- **Registration:** an attendee opens the Join URL (`/?code=...`), enters a **Display Name**, and clicks Join. If Registration is open and the **Join Code** matches config, the server creates a **Participant**, stores a hashed 256-bit random session token in SQL, and sets an `HttpOnly; SameSite=Lax` cookie.
- **Wrong Join Code:** a wrong or missing Join Code is refused with a message to ask a **Facilitator** for the link.
- **Transfer Codes:** a signed-in Participant can generate a short-lived (5 minute), single-use **Transfer Code** on Settings and redeem it on a second device to sign in as the same Participant, even after Registration has closed. Reused, expired, or invalid Transfer Codes are refused.
- **Current user and sign-out:** `GET /api/me` returns the current Participant (or 401 when signed out). `POST /api/sign-out` deletes the session and clears the cookie.
- **Pages:**
  - The registration page shows the one-line data notice saying only the Display Name is stored to run the Workshop and deleted afterwards.
  - The Settings page shows the Participant's Display Name, a Transfer Code generator, and Sign out.

Uses plain Effect, `HttpApi`, Web Crypto, and SQL (see ADR-0002). No external auth library.

**Blocked by:** 01: Walking skeleton

**Status:** ready-for-agent

- [x] Registering with the correct Join Code and a valid Display Name creates a Participant and sets an `HttpOnly` session cookie
- [ ] Registering with a wrong or missing Join Code fails with `InvalidJoinCode` and creates no Participant
- [x] A signed-in Participant can generate a single-use Transfer Code and redeem it on another client as the same Participant
- [ ] Reused, expired, and invalid Transfer Codes are rejected
- [x] `GET /api/me` returns the current Participant and refuses unauthenticated requests
- [x] `POST /api/sign-out` ends the session
- [x] The registration page shows the one-line data notice
- [ ] HTTP API tests cover every criterion above

## Comments

**2026-11-30 (code review of `cb12a5b~1...HEAD`):** Implemented, but the tests have gaps. Still to do:
- Test an expired Transfer Code by advancing `TestClock` past 5 minutes.
- Test a missing or empty Join Code, and assert that no Participant is created.
- Assert the `HttpOnly` flag on the cookie.
- Make the sign-out test prove the server deleted the session row, not just that the cookie was dropped.

Other notes:
- Settings shows the fixed text "Valid for 5 minutes" and ignores the `expiresAt` the server returns.
- `Secure` is only set when the request looks like HTTPS (`isHttpsRequest`). ADR-0002 says always `Secure`.
