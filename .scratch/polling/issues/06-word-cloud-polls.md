# 06: Word Cloud Polls

**What to build:** Facilitators can add Word Cloud Polls. Participants type one short entry, which they can edit while the Poll is active. Results show as a cloud weighted by how often each entry was given, on the Presenter View and the Dashboard. A Facilitator can hide an inappropriate entry. See the spec's Data model section.

**Blocked by:** 04

**Status:** resolved

- [x] Facilitators can create a Word Cloud Poll with a question
- [x] Entries are normalised before storing (trimmed, inner whitespace collapsed, lowercased) and must be 1 to 40 characters; invalid entries fail with a clear error
- [x] Each Participant has one entry per Poll and can change it while the Poll is active
- [x] The results snapshot lists entries with their counts, leaving hidden entries out
- [x] A weighted cloud renders wherever results show
- [x] Facilitators can hide an entry from the Dashboard results page and the Presenter View; clearing Responses also clears hidden entries
- [x] Tests cover normalisation (so "Effect " and "effect" count together), the length limit, editing an entry and hiding one
