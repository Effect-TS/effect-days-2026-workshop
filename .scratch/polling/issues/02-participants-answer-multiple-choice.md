# 02: Participants join and answer a Multiple Choice Poll

**What to build:** An attendee opens the join URL with the Join Code and becomes a Participant on the Participant View. A Facilitator makes a Poll the Active Poll from the Dashboard. The Participant picks an option, can change it while the Poll is active, and sees their own Response. The Facilitator sees counts on a Dashboard results page. Live updates come in ticket 03; for now the Participant View and results refresh on load. See the spec's Identity, Data model and Snapshots sections, and ADR 0004.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The join endpoint checks the Join Code from config in constant time and sets a signed, HttpOnly, Secure, SameSite=Lax cookie with a random Participant id, valid for 24 hours
- [ ] A wrong or missing Join Code shows an invalid-link message on the Participant View
- [ ] Facilitators can activate and close a Poll; activating one closes the current Active Poll; activating the Active Poll again changes nothing
- [ ] The Participant snapshot returns the Active Poll (question and options, no results) or none, plus the Participant's own Response
- [ ] A Participant can submit and change one Response per Poll (an upsert); submitting to a Poll that isn't active fails with a clear error the Participant View shows
- [ ] The public results snapshot returns status, question, options, a count per option, the total and a revision number
- [ ] The Participant View shows the answer form, the Participant's own Response, or a waiting screen when no Poll is active
- [ ] The Dashboard has Activate/Close actions and a results page per Poll
- [ ] Tests cover valid and invalid Join Codes, the 24-hour cookie (with `TestClock`), one Response per Participant across two clients, changing a Response, rejection when not active, and activation closing the previous Poll
