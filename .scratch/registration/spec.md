# Registration

Status: ready-for-agent

## Problem Statement

About 80 attendees come to the Effect Days 2026 **Workshop**, which has a morning and an afternoon session. Facilitators need every attendee in the app quickly at the start of the day, so later features can work on a known list of **Participants**. Those later features are splitting Participants into groups and accepting exercise submissions. The app runs on a public URL, so random people shouldn't be able to join, and an attendee who switches between phone and laptop shouldn't end up as two people.

The app is also a teaching example. Attendees run their own copy locally as a sandbox, so the same feature has to work on their machine without any setup.

## Solution

**Facilitators:**
- Sign in, open **Registration**, and put the **Join Screen** on the projector. It shows the Join URL, a QR code for it, and a live count of **Participants**.

**Attendees:**
- Scan the QR code or type the URL, then sign in with GitHub or Google. That first **Sign-in** is their **Registration**.
- Land on a plain Settings page where they can fix their **Display Name**.
- Can sign in again on any device with the same **Sign-in Method** and are still the same Participant.

**Closing Registration:**
- When everyone is in, a Facilitator closes Registration.
- From then on, nobody new can register, but existing Participants can still sign in.

**Local sandbox:**
- Uses the same rules.
- Signs in with an email code that's printed to the terminal instead of being emailed.
- Uses its own config and data, and never talks to the live app.

## User Stories

1. As an attendee, I want to scan a QR code on the projector, so that I can reach the registration page without typing a URL.
2. As an attendee, I want the Join URL shown in readable text next to the QR code, so that I can type it on a laptop that can't scan.
3. As an attendee, I want to register by signing in with GitHub, so that I don't have to create yet another password.
4. As an attendee without a GitHub account, I want to register with Google instead, so that I'm not excluded.
5. As an attendee, I want my Display Name to start as the name from my Sign-in Method, so that I don't have to type anything to finish registering.
6. As a Participant, I want to change my Display Name, so that I can fix typos or use the name I go by.
7. As a Participant, I want to see which Sign-in Method I registered with, so that I remember which one to use on my other devices.
8. As a Participant, I want to be told to use the same Sign-in Method every time, so that I don't accidentally become two Participants.
9. As a Participant, I want to sign in on my laptop after registering on my phone, so that I'm the same Participant on both.
10. As a Participant, I want to sign in again after Registration has closed, so that a cleared cookie or a new device doesn't lock me out.
11. As a Participant, I want to sign out, so that I can leave a shared machine safely.
12. As an attendee, I want the sign-in page to say in one line what data is stored and why, so that I know what I'm agreeing to.
13. As an attendee who opens a Join URL with a wrong or missing Join Code, I want a clear message to ask a Facilitator for the link, so that I know what to do next.
14. As an attendee who tries to register while Registration is closed, I want to be told it's closed, so that I know to ask a Facilitator.
15. As a Facilitator, I want to sign in with GitHub or Google and be recognised as a Facilitator by my verified email, so that I don't need a separate admin login.
16. As a Facilitator, I want to never be counted as a Participant, so that my test sign-ins don't show up in the count or, later, in groups.
17. As a Facilitator, I want to sign in without the Join Code, so that I can get into the app before Registration opens.
18. As a Facilitator, I want Registration to start closed, so that nobody can register before I'm ready.
19. As a Facilitator, I want to open Registration from the Join Screen, so that attendees can start joining when I say so.
20. As a Facilitator, I want to close Registration from the Join Screen, so that a leaked URL can't be used to add junk Participants for the rest of the day.
21. As a Facilitator, I want the Join Screen to hide the QR code and say "Registration is closed" while it's closed, so that the projector never shows a link that won't work.
22. As a Facilitator, I want the Join Screen to show a live count of registered Participants, so that I know when the room is in.
23. As a Facilitator, I want the Join Screen to be visible only to Facilitators, so that the open/close control isn't public.
24. As a Facilitator, I want the Join Code to come from config, so that I can rotate it by redeploying if it leaks.
25. As a Facilitator, I want the list of Facilitator emails to come from config, so that adding a co-facilitator doesn't need a code change.
26. As a Participant working locally, I want to sign in with an email code printed in my terminal, so that I can run the app without setting up OAuth.
27. As a Participant working locally, I want to add my own email to the local Facilitator config, so that I can try the Facilitator features in my sandbox.
28. As a Participant working locally, I want the local app to follow the same Registration rules as the live app, so that what I study is what actually runs.
29. As a Participant reading the code, I want the difference between local and live sign-in to be a single Layer swap, so that I can see how Effect separates configuration from behaviour.

## Implementation Decisions

- **Authentication:**
  - Use `@yielded/auth`, pinned to an exact beta version (see ADR-0001).
  - The live app enables the GitHub and Google OAuth providers. The local app enables email codes, with a delivery service that writes the code to the terminal.
  - Only the Layer that provides the Sign-in Methods differs between the two. All other code is shared.
- **Sessions:** use stateful sessions stored with the app's data.
- **Persistence:** Cloudflare D1 on the live app. Locally, SQLite through the same Effect SQL interface. Yielded Auth's own tables sit next to the app's tables.
- **Domain records:**
  - A Participant has an ID, a Display Name and a reference to its auth user.
  - Registration state is a single open/closed flag for the Workshop, which starts closed.
  - Facilitators are not stored as records. A signed-in user is a Facilitator if their verified email is in the Facilitator allowlist from config.
- **Registration rule:** when a Sign-in finishes for a user who isn't a Participant or a Facilitator, a Participant is created only if Registration is open **and** the Sign-in started from a Join URL with the correct Join Code. Otherwise the Sign-in is refused with the matching message (closed, or a wrong/missing Join Code). The Join Code has to survive the OAuth round trip, for example inside the OAuth transaction state or a short-lived cookie set before redirecting.
- **Email scope:** the GitHub provider asks for the scope that gives a verified email, because Facilitator recognition depends on it.
- **Config:** the Join Code, the Facilitator email allowlist, the OAuth client credentials and the Yielded Auth keys all come from Effect Config. Secrets are Cloudflare secrets on the live app and a local env file in the sandbox.
- **HTTP API:** one Effect `HttpApi` covers:
  - the current user (Participant or Facilitator, with Display Name and Sign-in Method);
  - updating the Display Name;
  - reading the Registration state and Participant count (Facilitator only);
  - opening and closing Registration (Facilitator only).
  Auth routes are mounted from Yielded Auth.
- **Join Screen:**
  - Facilitator only.
  - Renders the Join URL (including the Join Code) and a QR code generated in the browser from that URL.
  - Shows the Participant count, refreshed on a short interval. Polling is enough; no push channel.
- **Pages** (built with the Effect UI framework):
  - the sign-in page, with GitHub and Google buttons live or an email field locally, plus the one-line data notice;
  - the Settings page: Display Name, Sign-in Method, Sign out;
  - the Join Screen.
- **Display Name:** defaults to the name from the Sign-in Method, or the part of the email before the `@` if there's no name. Duplicates are allowed. It must not be blank, and is capped at a short length.
- **Deployment:** Alchemy creates the Worker, the D1 database and the secrets.

## Testing Decisions

- **Test seam:** test at the `HttpApi` level only. Run the real API Layer in-process against in-memory SQLite, with the local email-code Sign-in Method whose delivery service is swapped for one that captures codes. This seam can sign in as any user, Participant or Facilitator, without OAuth.
- **What a good test covers:** the observable outcome of an HTTP flow, such as whether someone is now a Participant, what the count is, or which error comes back. Tests don't check tables or internal services.
- **Cases to cover:**
  - registering while open with the correct Join Code;
  - refusal when closed;
  - refusal with a wrong or missing Join Code;
  - an existing Participant signing in again after close;
  - a Facilitator never becoming a Participant and not needing the Join Code;
  - Facilitator-only endpoints refusing Participants;
  - editing the Display Name, including blank and too long;
  - Registration starting closed.
- **Not tested here:** the OAuth providers. That's the library's job, and ADR-0001 explains why we don't fake them.
- **Prior art:** none yet in this repo. The Yielded Auth example tests (`examples/auth/test/oauth.test.ts` in its repo) show the in-process HTTP pattern.

## Out of Scope

- Workshop sessions (morning/afternoon) as a concept.
- Removing or merging Participants, including cleaning up duplicates created by two Sign-in Methods.
- Account linking between Sign-in Methods.
- Groups and exercise submissions.
- Any connection between a local sandbox and the live app.
- An in-app account deletion feature. Facilitators wipe the live database after the Workshop.
- Per-attendee invites, email delivery on the live app, and any registration window other than the Facilitator's open/close toggle.

## Further Notes

- The Join Code and Open/Closed Registration overlap on purpose. The code keeps out people who merely find the URL, and closing Registration limits the damage if the code leaks.
- Effect Days is in the EU, so the sign-in page has to state what's stored (name and verified email) and why, and that it's deleted after the Workshop.
- Before implementation, check the current `@yielded/auth` beta API against its docs. It ships weekly.
