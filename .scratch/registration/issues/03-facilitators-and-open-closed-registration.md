# 03: Facilitators and Open/Closed Registration

**What to build:**
- **Facilitators:** a person whose verified email is in the Facilitator allowlist (from config) is recognised as a **Facilitator** when they sign in. They don't need the **Join Code** and never become a **Participant**.
- **Open/Closed Registration:** **Registration** starts closed. A Facilitator opens and closes it from a minimal, Facilitator-only **Join Screen** with an Open/Close toggle. While it's closed:
  - new attendees are refused with a "Registration is closed" message;
  - existing Participants can still sign in.

**Blocked by:** 02: Local sign-in and Registration with a Join Code

**Status:** ready-for-agent

- [ ] A Facilitator email allowlist is read from config
- [ ] A Facilitator who signs in is recognised as a Facilitator, isn't counted as a Participant, and doesn't need the Join Code
- [ ] Registration is closed on a fresh database
- [ ] Facilitator-only endpoints open and close Registration and refuse Participants and anonymous requests
- [ ] While Registration is closed, a new attendee with the correct Join Code is refused with a "Registration is closed" message
- [ ] While Registration is closed, an existing Participant can still sign in
- [ ] The Join Screen is Facilitator-only and has a working Open/Close toggle
- [ ] HTTP API tests cover every criterion above
