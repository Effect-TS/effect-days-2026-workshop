# A Slidev component activates Polls with an Embed Key

To make a **Poll** active when its slide is shown, decks use a `<LivePoll>` Vue component (a file in this repo, copied into a deck) that wraps the **Embed** iframe. It calls Slidev's `onSlideEnter` only in the play and presenter views and never in previews, the overview or export, then tells the iframe to activate the **Poll** using an **Embed Key**. A **Facilitator** creates the key on the Dashboard and pastes it once into that browser, where it stays in localStorage and never enters the deck source. Activation is idempotent because the presenter and audience windows can both fire it.

## Considered Options

- **Activate when the iframe loads.** Slidev mounts the previous, next and eventually all slides ahead of time, so an iframe loading says nothing about which slide is shown.
- **Facilitator signs in inside the iframe.** The Access cookie isn't sent to a cross-site iframe, and partitioned cookies would need sign-in inside each deck's site.
- **Embed Key in the deck source.** Simpler, but anyone reading a published deck would get the key.
- **Google Slides add-on or Chrome extension.** Google Slides can't embed live pages; its users switch to the **Presenter View** in a browser tab instead.
