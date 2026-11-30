# 05: Edit Display Name

**What to build:**
- On the Settings page, a **Participant** can change their **Display Name**.
- Blank names and names over 60 characters are rejected.
- Display Names don't need to be unique.

**Blocked by:** 02: Registration, sessions, and Transfer Codes

**Status:** ready-for-agent

- [ ] An endpoint updates the current Participant's Display Name
- [ ] Blank and too-long Display Names (over 60 characters) are rejected with a clear error
- [ ] Two Participants can have the same Display Name
- [ ] Facilitators and anonymous requests cannot call the Display Name endpoint
- [ ] The Settings page has a form that edits the Display Name and shows validation errors
- [ ] HTTP API tests cover every criterion above
