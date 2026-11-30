# 05: Edit Display Name

**What to build:**
- A new **Participant**'s **Display Name** defaults to the name from their **Sign-in Method**, or to the part of their email before the `@` if there's no name.
- On the Settings page, a Participant can change their Display Name.
- Blank names and names over a short length limit are rejected.
- Display Names don't need to be unique.

**Blocked by:** 02: Local sign-in and Registration with a Join Code

**Status:** ready-for-agent

- [ ] The Display Name defaults to the Sign-in Method's name, or to the part of the email before the `@`
- [ ] An endpoint updates the current Participant's Display Name
- [ ] Blank and too-long Display Names are rejected with a clear error
- [ ] Two Participants can have the same Display Name
- [ ] The Settings page has a form that edits the Display Name and shows validation errors
- [ ] HTTP API tests cover every criterion above
