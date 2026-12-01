# 04: Presenter View

**What to build:** A Facilitator opens Present on a Presentation and gets a full-screen Presenter View to project, for example when switching away from Google Slides. It starts on a join screen with the join URL and QR code. The right and left arrows move to the next or previous Poll and make it the Active Poll. A key closes the Active Poll and returns to the join screen. Multiple Choice results show live as bars. See the spec's Screens section.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] The Presenter View lives under the Dashboard paths (so ticket 08 protects it) and is opened from a Present action on each Presentation
- [ ] The join screen shows the join URL with the Join Code and its QR code, readable from the back of a room
- [ ] Right arrow moves to the next Poll and activates it; left arrow moves to the previous Poll and activates it; a key closes the Active Poll and returns to the join screen
- [ ] Multiple Choice results show as horizontal bars with counts, percentages and the total number of Responses, updating live
- [ ] The bar rendering is a shared piece reused by the Dashboard results page
- [ ] Checked by running the app with a phone joining from the QR code
