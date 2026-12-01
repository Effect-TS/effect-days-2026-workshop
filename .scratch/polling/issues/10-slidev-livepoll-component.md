# 10: Slidev `<LivePoll>` component

**What to build:** A `<LivePoll>` Vue component, kept in the repo for copying into a Slidev deck, embeds a Poll's Embed and makes the Poll active when its slide is shown. It asks once for an Embed Key in the play or presenter view and keeps it in that browser's localStorage. The Dashboard offers a copyable snippet for each Poll. See the spec's Slidev component section and ADR 0005.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] The component takes the app URL and a Poll id and renders the Embed iframe
- [ ] Without a stored key, it shows a small key prompt only in the play or presenter view, and stores the key in localStorage
- [ ] On `onSlideEnter` it sends an activate message to the iframe, only for the main slide or presenter render context and never in print or export mode, nor in previews or the overview
- [ ] The rule deciding whether to activate is a pure function with a unit test covering each render context and print mode
- [ ] Each Poll on the Dashboard has a copyable `<LivePoll>` snippet
- [ ] Usage instructions sit next to the component
- [ ] Checked by hand in a real Slidev deck: reaching the slide activates the Poll, and opening the overview or exporting to PDF does not
