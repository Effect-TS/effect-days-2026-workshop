# Workshop components for Slidev

- `WorkshopSetup.vue`: the deck's setup slide. Enter the Embed Key and pick the Presentation once; every other component uses them.
- `LivePoll.vue`: shows a Poll's live results (its Embed). When you reach the slide in the play or presenter view, it makes the Poll the Active Poll. Previews, the overview, and printing or exporting the deck never activate it. See ADR 0005.
- `JoinQr.vue`: shows the Workshop's live join QR code (`/embed/join`).

## Set up a deck

1. Copy `WorkshopSetup.vue`, `LivePoll.vue`, `JoinQr.vue`, `workshopDeck.ts`, `deckPolls.ts` and `livePollActivation.ts` into the deck's `components/` folder. Slidev registers the components from there; no import is needed.
2. Add the app's URL to the deck's headmatter:

   ```yaml
   ---
   workshopApp: https://workshop.effect.website
   ---
   ```

3. Make the first slide the setup slide:

   ```md
   # Setup

   <WorkshopSetup />
   ```

4. Add a `<LivePoll>` for each Poll, by its position in the Presentation (counting from 1, in the Dashboard's order), and a `<JoinQr>` on your join slide:

   ```md
   ---
   layout: full
   ---

   <LivePoll :poll="2" />
   ```

   ```md
   <JoinQr theme="dark" />
   ```

   Both fill their parent. Give them a full-size layout, or wrap them in a sized element.

   On a dark slide, pass `theme="dark"` to either one (`<LivePoll :poll="2" theme="dark" />`). The Embed then has a transparent background and light text.

## Before the talk

1. On the Dashboard, open **Embed Keys** and create a key. Copy it; it is shown once.
2. Open the deck in the browser you'll present from, on the setup slide.
3. Paste the key and press **Save**, then pick the Presentation. The slide lists its Polls with the `<LivePoll>` that shows each one, so you can check them against the deck.

The key and the Presentation are stored in that browser's localStorage for the app's URL, never in the deck source. The presenter and audience windows share them. The form appears only in the play and presenter views, so it never shows up in an exported PDF.

An Embed Key lasts 24 hours. If it expires or is revoked, the slides say so; go back to the setup slide, press **Change** and paste a new key.

## During the talk

Reaching a `<LivePoll>` slide reads the Presentation again, then activates the Poll at that position, which closes whichever Poll was active before. Reordering Polls on the Dashboard changes which slide shows which Poll. Activation is idempotent, so the presenter and audience windows both sending it is fine. Leaving the slide leaves the Poll active; activate the next Poll, or close it from the Dashboard or the Presenter View.

A `<LivePoll>` needs the key to find its Poll, so a deck opened without the setup (a published deck, or an export from another browser) shows no results.

## How it talks to the app

`workshopDeck.ts` reads `GET /api/embed/presentations` directly, with the Embed Key as a bearer token; Embed control endpoints answer CORS requests from any origin. Activating a Poll and loading the Join Code still go through the Embed iframes (`postMessage`), as before.

## Requirements

Written against Slidev 53. It uses `onSlideEnter`, `onSlideLeave`, `useIsSlideActive`, `useSlideContext` (`$renderContext`), `useNav` (`isPrintMode`) and `configs` from `@slidev/client`.
