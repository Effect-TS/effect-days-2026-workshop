# Registration

Status: ready-for-agent

## Problem Statement

About 80 attendees come to the Effect Days 2026 **Workshop**, which has a morning and an afternoon session. Facilitators need every attendee in the app quickly at the start of the day, so later features can work on a known list of **Participants**. Those later features are splitting Participants into groups and accepting exercise submissions. The app runs on a public URL for the 8 hours of the Workshop and all data is deleted afterward, so it needs to stop outsiders from joining and stop attendees from impersonating each other or a **Facilitator**, without adding unnecessary auth friction. An attendee who scans the QR code on their phone also needs a way to move their Participant session to their laptop.

The app is also a teaching example. Attendees run their own copy locally as a sandbox, so the same feature has to work on their machine with zero external setup.

## Solution

**Facilitators:**
- Sign in with the **Facilitator Secret**, open **Registration**, and put the **Join Screen** on the projector. It shows the Join URL, a QR code for it, and a live count of **Participants**.

**Attendees:**
- Scan the QR code or type the Join URL, enter a **Display Name**, and click Join. That creates their **Participant** record and sets an `HttpOnly` session cookie.
- Land on a plain Settings page where they can edit their **Display Name**, generate a single-use **Transfer Code** to sign in on another device, or sign out.
- Can enter a **Transfer Code** on a second device (such as a laptop after scanning on a phone) to sign in as the same **Participant**, even after **Registration** is closed.

**Closing Registration:**
- When everyone is in, a Facilitator closes Registration.
- From then on, nobody new can register, but existing Participants can still use a Transfer Code to move devices.

**Local sandbox:**
- Runs the exact same Worker code locally through `alchemy dev` (workerd + local D1, no Cloudflare account needed).
- Uses the exact same registration, session, and transfer-code logic with local config defaults, and never talks to the live app.

## User Stories

1. As an attendee, I want to scan a QR code on the projector, so that I can reach the registration page without typing a URL.
2. As an attendee, I want the Join URL shown in readable text next to the QR code, so that I can type it on a laptop that can't scan.
3. As an attendee, I want to register by entering a Display Name on the Join URL, so that I can join in seconds without creating an account or password.
4. As a Participant, I want to change my Display Name, so that I can fix typos or use the name I go by.
5. As a Participant, I want to generate a short-lived, single-use Transfer Code on my phone and enter it on my laptop, so that I'm the same Participant on both devices.
6. As a Participant, I want to use a Transfer Code even after Registration has closed, so that switching to my laptop later in the day still works.
7. As a Participant, I want to sign out, so that I can leave a shared machine safely.
8. As an attendee, I want the registration page to say in one line what data is stored and why, so that I know what I'm agreeing to.
9. As an attendee who opens a Join URL with a wrong or missing Join Code, I want a clear message to ask a Facilitator for the link, so that I know what to do next.
10. As an attendee who tries to register while Registration is closed, I want to be told it's closed, so that I know to ask a Facilitator.
11. As a Facilitator, I want to sign in with the Facilitator Secret, so that I can manage Registration without external OAuth setup.
12. As a Facilitator, I want to never be counted as a Participant, so that my sign-ins don't show up in the count or, later, in groups.
13. As a Facilitator, I want to sign in without the Join Code and while Registration is closed, so that I can get into the app before Registration opens.
14. As a Facilitator, I want Registration to start closed, so that nobody can register before I'm ready.
15. As a Facilitator, I want to open Registration from the Join Screen, so that attendees can start joining when I say so.
16. As a Facilitator, I want to close Registration from the Join Screen, so that a leaked URL can't be used to add junk Participants for the rest of the day.
17. As a Facilitator, I want the Join Screen to hide the QR code and say "Registration is closed" while it's closed, so that the projector never shows a link that won't work.
18. As a Facilitator, I want the Join Screen to show a live count of registered Participants, so that I know when the room is in.
19. As a Facilitator, I want the Join Screen to be visible only to Facilitators, so that the open/close control isn't public.
20. As a Facilitator, I want the Join Code and Facilitator Secret to come from config, so that I can set or rotate them without a code change.
21. As a Participant working locally, I want `pnpm dev` to run the exact same app locally with zero setup, so that what I study is what actually runs.

## Implementation Decisions

- **Authentication & Sessions (see ADR-0002):**
  - No external auth library or OAuth provider. Sessions are 256-bit random tokens generated via Web Crypto (`crypto.getRandomValues`), stored as SHA-256 hex hashes in SQL (`sessions` table), and sent to browsers in an `HttpOnly; SameSite=Lax` cookie (`Secure` on HTTPS).
  - Both Participants and Facilitators use the same `sessions` table, distinguished by `role` (`"participant"` or `"facilitator"`). Facilitator sessions have `participant_id = NULL`.
- **Registration rule:**
  - `POST /api/register` takes `{ joinCode, displayName }`.
  - Refuses with `RegistrationClosed` (403) if Registration is closed.
  - Refuses with `InvalidJoinCode` (403) if `joinCode` does not match `JOIN_CODE` (constant-time compare).
  - Validates `displayName` (trimmed, non-blank, max 60 characters). Duplicates are allowed.
  - Creates the Participant and a session, sets the session cookie, and returns the Participant.
- **Transfer Codes:**
  - `POST /api/transfer-codes` (Participant only) generates an 8-character random code (uppercase alphanumeric without ambiguous `0/O/1/I`, formatted `XXXX-XXXX`), stores its SHA-256 hash in `transfer_codes` with a 5-minute expiry, and returns `{ code, expiresAt }`.
  - `POST /api/transfer` takes `{ code }` and works even when Registration is closed. It atomically marks the matching unused, unexpired row as used in a single `UPDATE ... RETURNING participant_id` statement (safe on D1 without transactions), creates a new session for that Participant, sets the session cookie, and returns the Participant. Invalid, expired, or already-used codes fail with `InvalidTransferCode` (401).
- **Facilitator sign-in:**
  - `POST /api/facilitator/sign-in` takes `{ secret }`, checks it in constant time against `FACILITATOR_SECRET`, creates a Facilitator session, and sets the session cookie.
- **Persistence:**
  - Cloudflare D1 on the live app and in `alchemy dev`; in-memory SQLite in tests, all through Effect `SqlClient`.
  - Migrations are plain single-statement `.sql` files in `apps/workshop/migrations/`.
  - D1 has no transactions: never use `sql.withTransaction`.
- **Config:**
  - `JOIN_CODE` and `FACILITATOR_SECRET` come from Effect Config (`Config.string` / `Config.redacted`), with local dev defaults so `pnpm dev` works out of the box. Production deployments override them via environment/secrets.
- **HTTP API:** one Effect `HttpApi` covers:
  - `GET /api/workshop`: Workshop name;
  - `POST /api/register`: register a new Participant with Join Code and Display Name;
  - `POST /api/transfer`: redeem a Transfer Code for a Participant session;
  - `POST /api/transfer-codes`: generate a single-use Transfer Code (Participant only);
  - `POST /api/facilitator/sign-in`: sign in as Facilitator with Facilitator Secret;
  - `GET /api/me`: current signed-in Participant or Facilitator (401 if signed out);
  - `PATCH /api/me/display-name`: update the current Participant's Display Name (Participant only);
  - `POST /api/sign-out`: delete the current session and clear the cookie;
  - `GET /api/registration`: Registration open/closed state, Participant count, and Join Code (Facilitator only);
  - `POST /api/registration`: open or close Registration (Facilitator only).
- **Join Screen:**
  - Facilitator only.
  - Renders the Join URL (`<origin>/?code=<JOIN_CODE>`) in large readable text and a QR code generated in the browser from that URL.
  - Shows the Participant count, refreshed on a short interval (polling every 3 seconds).
  - When Registration is closed, hides the QR code and Join URL and says "Registration is closed".
- **Pages** (built with `@effect/ui`):
  - **Join / Sign-in view** (when signed out):
    - Registration form (Display Name, Join Code pre-filled from `?code=...`, one-line data notice: "Your Display Name is stored to run the Workshop and deleted afterwards.");
    - Transfer Code form for signing in on another device;
    - Facilitator sign-in form.
  - **Settings view** (when signed in as Participant):
    - Display Name edit form with validation errors;
    - Transfer Code generator ("Move to another device") showing the code and expiry;
    - Sign out button.
  - **Join Screen** (when signed in as Facilitator):
    - Open/Close Registration toggle, Join URL, QR code, live Participant count, Sign out button.
- **Deployment:** Alchemy creates the Worker and the D1 database.

## Testing Decisions

- **Test seam:** test at the `HttpApi` level only. Run the real API Layer in-process against in-memory SQLite, with a cookie-aware HTTP client wrapper so browser sessions are exercised end-to-end without opening a port.
- **What a good test covers:** the observable outcome of an HTTP flow, such as whether someone is now a Participant, what the count is, or which error comes back. Tests don't inspect tables or internal services directly.
- **Cases to cover:**
  - Registration starting closed;
  - Facilitator signing in with the Facilitator Secret (and refusing a wrong secret), never becoming a Participant, and not needing the Join Code;
  - Facilitator opening and closing Registration, and Facilitator-only endpoints refusing Participants and anonymous requests;
  - Registering while open with the correct Join Code;
  - Refusal when closed (`RegistrationClosed`);
  - Refusal with a wrong or missing Join Code (`InvalidJoinCode`);
  - Generating and redeeming a Transfer Code on a second client, including after Registration has closed;
  - Refusing a reused, expired, or invalid Transfer Code;
  - Editing the Display Name, including blank, too long, and duplicate names;
  - Signing out ends the session.

## Out of Scope

- Workshop sessions (morning/afternoon) as a concept.
- OAuth providers (GitHub, Google) or email delivery.
- Removing or merging Participants.
- Groups and exercise submissions.
- Any connection between a local sandbox and the live app.
- An in-app account deletion feature. Facilitators wipe the live database after the Workshop.
- Recovering a Participant session after clearing cookies without a Transfer Code.

## Further Notes

- The Join Code and Open/Closed Registration overlap on purpose. The code keeps out people who merely find the URL, and closing Registration limits the damage if the code leaks.
- Effect Days is in the EU, so the registration page states in one line that only the Display Name is stored to run the Workshop and is deleted afterward.
