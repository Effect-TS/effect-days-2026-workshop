# 10: Slidev `<LivePoll>` component

**What to build:** A `<LivePoll>` Vue component, kept in the repo for copying into a Slidev deck, embeds a Poll's Embed and makes the Poll active when its slide is shown. It asks once for an Embed Key in the play or presenter view and keeps it in that browser's localStorage. The Dashboard offers a copyable snippet for each Poll. See the spec's Slidev component section and ADR 0005.

**Blocked by:** 09

**Status:** resolved

- [x] The component takes the app URL and a Poll id and renders the Embed iframe
- [x] Without a stored key, it shows a small key prompt only in the play or presenter view, and stores the key in localStorage
- [x] On `onSlideEnter` it sends an activate message to the iframe, only for the main slide or presenter render context and never in print or export mode, nor in previews or the overview
- [x] The rule deciding whether to activate is a pure function with a unit test covering each render context and print mode
- [x] Each Poll on the Dashboard has a copyable `<LivePoll>` snippet
- [x] Usage instructions sit next to the component
- [x] Checked by hand in a real Slidev deck: reaching the slide activates the Poll, and opening the overview or exporting to PDF does not

## Comments

Checked by hand with a throwaway Slidev 53.2.1 deck against `pnpm dev`, driven by headless Chromium. Reaching a `<LivePoll>` slide in the play view and in the presenter view activated its Poll, and the arrow key to the next `<LivePoll>` slide switched the Active Poll. None of these activated a Poll: the premounted next slide, the presenter's next-slide preview, `/overview`, the quick overview (`o`), `?print`, `/export`, and `slidev export` to PDF. The key prompt showed only in the play view, and saving a key there activated the Poll on the current slide.
