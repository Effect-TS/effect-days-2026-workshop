# Live polling for the Workshop

Status: ready-for-agent

## Problem Statement

The two **Facilitators** running the **Workshop** in Livorno want to put questions to the room during their talks and see the answers come in live, the way Poll Everywhere works, without paying for or depending on Poll Everywhere. Their slides are in Slidev and Google Slides. The current app handles workshop registration, which nobody needs any more: the room needs fast, anonymous polling that shows up on the projector, ideally inside the slide itself.

## Solution

Replace the registration app with a live polling app.

- **Facilitators** sign in through Cloudflare Access and use a Dashboard to build **Presentations**: ordered lists of **Multiple Choice Polls** and **Word Cloud Polls**.
- **Participants** scan a QR code that carries the **Join Code**, and their phone opens the **Participant View**. No name, email or account is needed. The phone follows whichever **Poll** is the **Active Poll**, and the Participant answers with one tap or a short word.
- Live results show in two places:
  - The **Presenter View**: a full-screen page the Facilitator projects, used with Google Slides or anywhere else. Arrow keys step through a Presentation's Polls and make each one active.
  - The **Embed**: a read-only results page that sits in a Slidev slide as an iframe. A small `<LivePoll>` Slidev component makes its Poll active when the slide is shown, using an **Embed Key**.

Vocabulary follows `GLOSSARY.md`. Architecture follows ADRs 0003 (one Durable Object holds the Workshop), 0004 (Cloudflare Access for Facilitators, anonymous Participants) and 0005 (Slidev component with Embed Keys).

## User Stories

### Joining as a Participant

1. As an attendee, I want to scan a QR code on the projector and land straight on the Participant View, so that I can take part in seconds.
2. As an attendee, I want the Join Code to be filled in from the QR code, so that I never type it on a phone.
3. As an attendee on a laptop, I want to type the join URL with the Join Code, so that I can take part without a phone.
4. As an attendee with a wrong or missing Join Code, I want a clear message that the link isn't valid, so that I know to scan the QR code again.
5. As a Participant, I want to stay joined for the whole day without re-joining after lunch, so that taking part stays effortless.
6. As a Participant, I want to never give my name or email, so that I can answer honestly.

### Answering Polls

7. As a Participant, I want the Participant View to switch to the Active Poll by itself, so that I never refresh or hunt for a link.
8. As a Participant, I want a waiting screen when no Poll is active, so that I know the page is working and what to expect.
9. As a Participant, I want to pick one option in a Multiple Choice Poll with one tap, so that answering is instant.
10. As a Participant, I want to change my choice while the Poll is still active, so that I can correct a mis-tap or change my mind.
11. As a Participant, I want to type a short answer to a Word Cloud Poll, so that I can contribute in my own words.
12. As a Participant, I want to edit my Word Cloud answer while the Poll is active, so that I can fix a typo.
13. As a Participant, I want to see the Response I submitted, so that I know it was counted.
14. As a Participant, I want to be told when a Poll closes before my answer is in, so that I'm not confused when submitting fails.
15. As a Participant, I want the Participant View to recover by itself after my phone loses wifi or sleeps, so that I don't miss the next Poll.
16. As a Participant, I want to never see other people's answers on my phone, so that the room isn't anchored by early answers.

### Signing in as a Facilitator

17. As a Facilitator, I want to sign in with my email and a one-time PIN, so that I have no password to remember.
18. As a Facilitator, I want only the two Facilitators' emails to get in, so that attendees can't change Polls.
19. As a Facilitator, I want to stay signed in for the whole day, so that I'm never sent to a login page mid-talk.
20. As a developer, I want a stand-in Facilitator identity in local dev, so that I can build the Dashboard without Cloudflare Access in front.

### Building Presentations on the Dashboard

21. As a Facilitator, I want to see every Presentation and its Polls in order on the Dashboard, so that I can prepare and review my talk.
22. As a Facilitator, I want to see the other Facilitator's Presentations too, so that we can cover for each other.
23. As a Facilitator, I want to create and rename a Presentation, so that each talk has its own set of Polls.
24. As a Facilitator, I want to delete a Presentation I no longer need, so that the Dashboard stays tidy.
25. As a Facilitator, I want to add a Multiple Choice Poll with a question and 2 to 10 option labels, so that I can ask a closed question.
26. As a Facilitator, I want to add a Word Cloud Poll with a question, so that I can collect short free-text answers.
27. As a Facilitator, I want to reorder the Polls in a Presentation, so that they match my slides.
28. As a Facilitator, I want to edit a Poll's question and options before it has Responses, so that I can fix mistakes.
29. As a Facilitator, I want to be stopped from editing a Poll's options once it has Responses, so that results never mix answers to different options.
30. As a Facilitator, I want to delete a Poll, so that I can drop one I won't use.
31. As a Facilitator, I want to turn Hidden Results on for a Poll, so that the room answers before seeing what others said.
32. As a Facilitator, I want to see each Poll's results on the Dashboard, so that I can look back at them after the talk.
33. As a Facilitator, I want to clear a Poll's Responses after confirming, so that I can rerun it after a rehearsal.
34. As a Facilitator, I want to copy a ready-made `<LivePoll>` snippet for a Poll, so that I can paste it into my Slidev deck.

### Running a Poll live

35. As a Facilitator, I want to make a Poll the Active Poll, so that Participants can answer it.
36. As a Facilitator, I want making a Poll active to close whichever Poll was active before, so that the room only ever answers one question.
37. As a Facilitator, I want to close the Active Poll, so that no more Responses come in while I discuss the results.
38. As a Facilitator, I want to reopen a Closed Poll, so that latecomers can still answer.
39. As a Facilitator, I want to reveal the results of a Poll with Hidden Results, so that I control when the room sees them.
40. As a Facilitator, I want to hide an inappropriate Word Cloud entry, so that it disappears from the cloud on the projector.

### Presenter View

41. As a Facilitator using Google Slides, I want to open a full-screen Presenter View for a Presentation in a browser tab, so that I can switch to it when I reach a Poll.
42. As a Facilitator, I want the Presenter View to start on a join screen with the join URL and QR code, so that the room can join before the first Poll.
43. As a Facilitator, I want the right arrow to move to the next Poll and make it active, so that running Polls feels like advancing slides.
44. As a Facilitator, I want the left arrow to move back to the previous Poll and make it active, so that I can return to an earlier question.
45. As a Facilitator, I want a key that closes the Active Poll and returns to the join screen, so that I can end polling.
46. As a Facilitator, I want a key that reveals Hidden Results, so that I never need the mouse while presenting.
47. As a Facilitator, I want Multiple Choice results as bars with counts, percentages and a total Response count, so that the room can read them from the back.
48. As a Facilitator, I want Word Cloud results as a cloud weighted by how often each entry was given, so that common answers stand out.
49. As a Facilitator, I want results to update within a second of a Response, so that the room sees its answers land.
50. As a Facilitator, I want the Presenter View to need my sign-in, so that nobody else can control Polls from it.

### Embedding in Slidev

51. As a Facilitator, I want to embed a Poll's live results in a Slidev slide, so that the room sees results without leaving my deck.
52. As a Facilitator, I want the Poll to become active when I reach its slide, so that I never touch a control panel mid-talk.
53. As a Facilitator, I want previews, the overview and PDF export not to activate Polls, so that rehearsing or exporting never disrupts the room.
54. As a Facilitator, I want to create an Embed Key on the Dashboard and paste it into my deck's browser once, so that my deck source never contains a secret.
55. As a Facilitator, I want to revoke an Embed Key, so that a leaked key stops working at once.
56. As a Facilitator, I want an Embed Key to expire after the day, so that a forgotten key stops working on its own.
57. As a viewer of a published deck, I want Embeds to show results read-only without a key, so that the deck still works after the Workshop.
58. As a Facilitator, I want an Embed to respect Hidden Results, so that the slide doesn't spoil the answer.

### Operations

59. As a Facilitator, I want results to stay available after the Workshop, so that I can refer back to them.
60. As a developer, I want the whole app to run locally with one command, so that I can work without deploying.
61. As a developer, I want Cloudflare Access, the Worker and the Durable Object all defined in the Alchemy stack, so that deploying sets up everything.

## Implementation Decisions

### What goes

- Delete the registration feature end to end: the Participant registration, Display Names, Transfer Codes, Open/Closed Registration, the Facilitator Secret, the session tables and D1 migrations, the D1 database resource, the old domain API, the old web pages, and the old tests. `@effect/sql-d1` is no longer needed.

### Architecture (ADR 0003)

- One stateless Cloudflare Worker serves the built frontend as static assets and hosts the `HttpApi`.
- One SQLite-backed Durable Object, addressed by a fixed name and with a Western Europe location hint, holds all Workshop state and all live WebSocket connections. The Worker forwards API calls and WebSocket upgrades to it.
- The Workshop's logic lives in an Effect service (the **Workshop room service**) that depends only on `SqlClient` and a clock. The Durable Object hosts it on its own SQLite storage, and tests host it on `@effect/sql-sqlite-node`. Its schema is migrated when the Durable Object starts.
- The Workshop room service's operations, roughly:
  - Presentations: create, rename, delete, list with their Polls.
  - Polls: add, edit, delete, reorder, set Hidden Results.
  - Live control: activate, close, reveal results, clear Responses, hide a Word Cloud entry.
  - Participants: submit a Response, get the Participant snapshot.
  - Results: get a Poll's results snapshot, subscribe to snapshot changes.
  - Embed Keys: create, list, revoke, verify.

### Data model

- **Presentation**: id, title, ordered Polls.
- **Poll**: id, Presentation id, position, kind (Multiple Choice or Word Cloud), question, options (Multiple Choice only, 2 to 10 short labels, each with a stable id), Hidden Results flag, results revealed flag, status.
- **Poll status** is Draft (never activated), Active, or Closed:
  - At most one Poll in the Workshop is Active.
  - Activating a Poll closes the current Active Poll in the same transaction.
  - Activating a Closed Poll reopens it.
  - Activating the Active Poll again does nothing (activation is idempotent).
- **Response**: Poll id, Participant id, the chosen option id or the Word Cloud text, updated-at. At most one per Participant per Poll, written as an upsert.
- **Word Cloud entries** are normalised before storing: trimmed, inner whitespace collapsed, lowercased, 1 to 40 characters. Hidden entries are stored per Poll by their normalised text and left out of results.
- **Embed Key**: id, hash of the secret, created-at, expires-at (24 hours after creation), revoked-at. The plain key is shown once at creation and never stored.
- Editing a Poll's options is rejected while the Poll has Responses. Clearing Responses removes that Poll's Responses and hidden entries.

### Identity (ADR 0004)

- **Participant**: the join endpoint checks the Join Code (from config, compared in constant time). It then sets a signed, HttpOnly, Secure, SameSite=Lax cookie holding a random Participant id, valid for 24 hours and signed with an HMAC key from config. Requests carrying a valid cookie are treated as that Participant. Nothing is stored about a Participant until they respond.
- **Facilitator**: a Facilitator identity service decides whether a request comes from a Facilitator.
  - In production it verifies the Cloudflare Access JWT from the `Cf-Access-Jwt-Assertion` header against the team's published keys and the Access application's audience, and reads the Facilitator's email.
  - In dev and tests a stand-in trusts a plain header carrying an email.
  - Facilitator endpoints fail with `Unauthorized` when no Facilitator is identified.
- Cloudflare Access is provisioned in the Alchemy stack: an Access Application covering the Dashboard paths (including the Presenter View) and the Facilitator API paths, with a policy allowing the two Facilitator emails from config through email one-time PIN.
- **Embed Key**: Embed control requests carry the key as a bearer token. The service hashes it and checks that it exists, hasn't expired and hasn't been revoked. A key can only activate or close a Poll.

### HTTP API (`@workshop/domain`)

The API is split into groups by caller:

- **Participant**: join with Join Code; get the Participant snapshot; submit a Response to the Active Poll. Submitting fails with a clear error when the Poll isn't active or the input is invalid.
- **Facilitator** (behind Access): all Dashboard operations listed under the Workshop room service, plus listing Presentations with each Poll's status and Response count.
- **Results** (public): get a Poll's results snapshot.
- **Embed control** (Embed Key): activate a Poll, close a Poll.

### Snapshots and live updates

- **Results snapshot** for one Poll:
  - Its status, kind, question and options.
  - Whether results are hidden (Hidden Results on and not yet revealed).
  - The total Response count.
  - For Multiple Choice: a count per option. For Word Cloud: entries with their counts, hidden entries left out.
  - A revision number.

  When results are hidden, the counts are left out and only the total is sent.
- **Participant snapshot**: the Active Poll (question, kind and options, no results) or none, plus the requesting Participant's own Response to it.
- **WebSockets**:
  - Clients open one WebSocket through the Worker. The Worker tags it with its role (Participant, Presenter View for a Presentation, or Embed for a Poll) and the Durable Object keeps it with the hibernation API.
  - The Durable Object pushes the full snapshot for that role on connect and after changes, throttled to a few per second. Results-view broadcasts are batched; Participants only get messages when the Active Poll or their own Response changes.
  - Ping and pong are handled by the platform without waking the object.
  - Clients reconnect with jittered backoff, also on going back online or the tab becoming visible, and ignore older revisions.

### Screens (`@effect/ui`)

- **Participant View**, at the join URL. It shows the Active Poll's answer form, the Participant's own Response, a waiting screen, and an invalid-link message.
- **Dashboard** (behind Access): Presentations and their Polls, the editing forms, a per-Poll results page with clearing and hiding entries, Embed Key creation and revocation, and the copyable `<LivePoll>` snippet.
- **Presenter View** (behind Access, under the Dashboard paths):
  - It starts on the join screen (join URL with the Join Code, and its QR code).
  - The right and left arrows move to the next or previous Poll and activate it.
  - One key closes the Active Poll and returns to the join screen; another reveals Hidden Results.
- **Embed** (public): a minimal results page for one Poll. It sends `Content-Security-Policy: frame-ancestors *`, accepts control messages from its parent window, and on an activate message calls Embed control with the Embed Key from the message. Other public pages keep default framing.
- Results look the same in the Presenter View, the Embed and the Dashboard: bars with counts, percentages and the total for Multiple Choice, and a weighted cloud for Word Cloud.

### Slidev component (ADR 0005)

- A `<LivePoll>` Vue component, kept in the repo for copying into a deck, takes the app URL and a Poll id and renders the Embed iframe.
- It asks for an Embed Key once, only in the play or presenter view, and keeps the key in localStorage.
- On `onSlideEnter` it sends the iframe an activate message containing the key, but only when its render context is the main slide or presenter view and not print or export mode. The rule deciding whether to activate is a pure function.

### Config

- Join Code, cookie signing key, the Cloudflare Access team domain and application audience, and the two Facilitator emails come from config. Secrets come from Infisical in production and `.env` locally, as now.

## Testing Decisions

- Good tests drive the app the way its callers do and check what they would see: API responses and snapshots, never tables or internal state.
- **Main seam: the `HttpApi` in-process.** Extend the existing harness pattern: the real `ApiLayer` through `HttpRouter.toWebHandler`, typed `HttpApiClient`s with one cookie jar per client (each a separate device), and the Workshop room service on in-memory `@effect/sql-sqlite-node`.
  - Facilitators are simulated with the stand-in identity header.
  - Embed control uses keys created through the API.
  - Time-based rules (24-hour cookies, Embed Key expiry) use `TestClock`.
- **Live results are tested through the results and Participant snapshot endpoints**, not WebSockets. The WebSocket and Durable Object layer is a thin adapter that pushes those same snapshots, and it is checked by running the app.
- **Facilitator identity in production** gets a focused test: JWTs signed with a locally generated key pair, covering valid, expired, wrong-audience and bad-signature tokens.
- **Slidev activation rule** gets a unit test of the pure function. The component itself is checked by hand in a real deck.
- Behaviours to cover:
  - Joining: valid and invalid Join Code, and the cookie lasting 24 hours.
  - Responses: one per Participant, changing an answer, rejected when the Poll isn't active.
  - Poll lifecycle: activating closes the previous Poll, reopening, idempotent activation.
  - Editing: locked once Responses exist; clearing Responses.
  - Hidden Results and revealing them.
  - Word Cloud: normalising entries and hiding them.
  - Embed Keys: creating, expiry, revoking.
  - Facilitator-only endpoints rejecting Participants.
- **Prior art:** the current app's `TestApp` harness and its `Workshop` and `Registration` test files. Replace them, but keep their style: an Effect `it.effect` per behaviour and several clients per app.

## Out of Scope

- Participant sign-in of any kind, including email or magic links. A later feature would add it with Yielded Auth and let the first sign-in claim the device's Participant id.
- Poll types other than Multiple Choice and Word Cloud (Q&A, ranking, rating scales, correct answers or quizzes).
- A Google Slides add-on or Chrome extension. Google Slides users switch to the Presenter View.
- A published npm Slidev addon. The component is copied from the repo.
- CSV or other result exports.
- Showing results on Participants' phones.
- More than one Workshop, Facilitator accounts beyond the Access allowlist, or per-Facilitator ownership.
- Deploy freezes or other operational enforcement on the Workshop day.

## Further Notes

- The venue is in Livorno, Italy, hence the Western Europe location hint.
- The audience is about 70–80 people on shared conference wifi, so expect bursts of Responses in the same few seconds and frequent reconnects.
- A redeploy drops every WebSocket. Clients reconnect and resynchronise from the next snapshot.
- Nobody has yet checked that `alchemy dev` emulates Durable Object SQLite and hibernation locally, or which Durable Object SQL client works best with Alchemy (`@effect/sql-sqlite-do` or plain `storage.sql`). The first ticket should settle both before the rest builds on them.
