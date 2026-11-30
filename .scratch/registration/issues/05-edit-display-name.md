# 05: Edit Display Name

**What to build:**
- On the Settings page, a **Participant** can change their **Display Name**.
- Blank names and names over 60 characters are rejected.
- Display Names don't need to be unique.

**Blocked by:** 02: Registration, sessions, and Transfer Codes

**Status:** ready-for-agent

- [x] An endpoint updates the current Participant's Display Name
- [x] Blank and too-long Display Names (over 60 characters) are rejected with a clear error
- [x] Two Participants can have the same Display Name
- [ ] Facilitators and anonymous requests cannot call the Display Name endpoint
- [x] The Settings page has a form that edits the Display Name and shows validation errors
- [ ] HTTP API tests cover every criterion above

## Comments

**2026-11-30 (code review of `cb12a5b~1...HEAD`):** Implemented. The one gap is a test: only the Facilitator case is covered, and `PATCH /api/me/display-name` is never called anonymously. Add that test, then tick the last two boxes.
