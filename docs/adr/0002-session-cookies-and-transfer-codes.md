# Session cookies and single-use transfer codes

Participants register by opening the Join URL (with the **Join Code**) while **Registration** is open and entering a **Display Name**. The server creates a Participant record and a 256-bit random session token, stores the SHA-256 hash of the token in SQL, and sets an `HttpOnly; SameSite=Lax; Secure` cookie. To move an existing Participant from one device to another (such as phone to laptop), a signed-in Participant generates a short-lived, single-use **Transfer Code** on the Settings page and enters it on the second device. **Facilitators** sign in with a **Facilitator Secret** from Effect Config, checked in constant time, which starts a Facilitator session without creating a Participant.

We chose this over OAuth because the app only needs to run for an 8-hour workshop and all data is wiped afterward. The same code runs locally and on Cloudflare with no external auth provider, no third-party library, and no personal data stored beyond a self-chosen Display Name.

## Considered Options

- **GitHub and Google OAuth with `@yielded/auth` (formerly ADR-0001).** We dropped this after research showed that open Registration on SQL required custom storage code larger than the rest of the app, pulled in Drizzle for D1 migrations, and pinned a single-maintainer `0.1.0-beta` package. That was more than an 8-hour workshop needed.
- **Display Name and session cookie only.** Smaller by about 50 lines, but anyone who scanned the projector QR code on a phone would be stuck on that phone when it came time to submit code exercises from a laptop.
- **Unique handle and password with Web Crypto `PBKDF2`.** Familiar sign-in on any device with no external services, but password typos, forgotten passwords, and unique handle collisions add friction during a live room setup.

## Consequences

- A Participant who clears cookies on their only signed-in device without an active Transfer Code cannot recover their session unless a Facilitator reopens Registration for a new Participant record.
- No email addresses or OAuth tokens are stored, which keeps the EU data notice to one sentence about the Display Name.
- Local and live environments run the exact same auth code, differing only in config values (`JOIN_CODE` and `FACILITATOR_SECRET`).
