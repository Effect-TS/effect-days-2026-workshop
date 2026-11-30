# 03: Facilitators and Open/Closed Registration

**What to build:**
- **Facilitator sign-in:** a person who enters the **Facilitator Secret** (from Effect Config, compared in constant time) signs in as a **Facilitator**. They don't need the **Join Code**, can sign in while Registration is closed, and never become a **Participant**.
- **Open/Closed Registration:** **Registration** starts closed. A Facilitator opens and closes it from a Facilitator-only **Join Screen** with an Open/Close toggle. While it's closed:
  - new attendees are refused with `RegistrationClosed`;
  - existing Participants can still redeem a **Transfer Code**.

**Blocked by:** 02: Registration, sessions, and Transfer Codes

**Status:** ready-for-agent

- [x] `FACILITATOR_SECRET` is read from Effect Config and checked in constant time
- [x] A Facilitator who signs in is recognised as a Facilitator, isn't counted as a Participant, and doesn't need the Join Code
- [x] Wrong Facilitator Secret is rejected with 401
- [x] Registration is closed on a fresh database
- [ ] Facilitator-only endpoints open and close Registration and refuse Participants and anonymous requests
- [x] While Registration is closed, a new attendee with the correct Join Code is refused with `RegistrationClosed`
- [x] While Registration is closed, an existing Participant can still redeem a Transfer Code
- [x] The Join Screen is Facilitator-only and has a working Open/Close toggle
- [ ] HTTP API tests cover every criterion above

## Comments

**2026-11-30 (code review of `cb12a5b~1...HEAD`):** Implemented. The one gap is a test: open/close Registration (`POST /api/registration`) is never called anonymously. Add that test, then tick the last two boxes.
