# 07: Hidden Results

**What to build:** A Facilitator can turn on Hidden Results for a Poll, so the room answers before seeing any results. Until a Facilitator reveals them, results views show only the total number of Responses. Revealing works from the Dashboard and with a key in the Presenter View. See the spec's Snapshots section.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] A Poll has a Hidden Results setting that Facilitators can change on the Dashboard
- [ ] While results are hidden and not revealed, the results snapshot leaves out counts and entries and shows only the total
- [ ] Facilitators can reveal results from the Dashboard and with a key in the Presenter View, and the reveal reaches every results view live
- [ ] Tests cover the snapshot before and after revealing, for both Poll kinds
