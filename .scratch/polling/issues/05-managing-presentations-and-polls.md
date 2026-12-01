# 05: Managing Presentations and Polls

**What to build:** Facilitators can maintain their Presentations on the Dashboard: rename and delete Presentations, edit, delete and reorder Polls, reopen Closed Polls and clear a Poll's Responses. A Poll's options can't be edited once it has Responses. See the spec's Data model section.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Rename and delete a Presentation (deleting removes its Polls and their Responses)
- [ ] Edit a Poll's question and options; editing options is rejected while the Poll has Responses, with a message pointing at Clear Responses
- [ ] Delete a Poll, and reorder the Polls in a Presentation
- [ ] Activating a Closed Poll reopens it with its Responses kept
- [ ] Clear Responses asks for confirmation in the UI and removes the Poll's Responses
- [ ] The Dashboard shows each Poll's status (Draft, Active, Closed) and Response count
- [ ] Tests cover each operation, the edit lock and unlocking it by clearing, and reopening
