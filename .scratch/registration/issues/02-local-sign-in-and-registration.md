# 02: Local sign-in and Registration with a Join Code

**What to build:**
- **Sign-in:** an attendee opens the Join URL locally, asks for an email code, reads it in the terminal and signs in. This first **Sign-in** is their **Registration** and turns them into a **Participant**. Signing in again later returns the same Participant.
- **Wrong Join Code:** an attendee whose Join URL has a wrong or missing **Join Code** is refused with a message to ask a **Facilitator** for the link.
- **Pages:**
  - The sign-in page has a one-line data notice saying the name and verified email are stored to run the Workshop and deleted afterwards.
  - After signing in, the Participant lands on a read-only Settings page showing their **Display Name** and **Sign-in Method**, with Sign out.
- **For now:** Registration is treated as always open. Ticket 03 adds Open/Closed Registration.

This brings in `@yielded/auth`, pinned to an exact beta version (see ADR-0001), with stateful sessions stored in SQL. The local delivery service prints the email code to the terminal. The Join Code comes from Effect Config.

**Blocked by:** 01: Walking skeleton

**Status:** ready-for-agent

- [ ] Email-code sign-in works locally, with the code printed to the terminal
- [ ] First Sign-in with the correct Join Code creates exactly one Participant
- [ ] Signing in again as that Participant returns the same Participant and doesn't create a new one
- [ ] Signing in with a wrong or missing Join Code doesn't create a Participant and shows the "ask a facilitator" message
- [ ] A current-user endpoint returns the Participant's Display Name and Sign-in Method, and refuses requests without a session
- [ ] Sign out ends the session
- [ ] The sign-in page shows the data notice
- [ ] HTTP API tests cover every criterion above, signing in through the email-code method with a delivery service that captures codes
