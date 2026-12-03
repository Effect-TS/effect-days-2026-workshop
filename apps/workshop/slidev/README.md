# `<LivePoll>` and `<JoinQr>` for Slidev

`LivePoll.vue` shows a Poll's live results (its Embed) in a Slidev slide. When you reach the slide in the play or presenter view, it makes the Poll the Active Poll. Previews, the overview, and printing or exporting the deck never activate it. See ADR 0005.

`JoinQr.vue` shows the Workshop's live join QR code (`/embed/join`) in a Slidev slide, reusing the exact same Embed Key in `localStorage`. Without a key (or in overview/print mode), the Join Code is never loaded.

## Set up a deck

1. Copy `LivePoll.vue`, `JoinQr.vue` and `livePollActivation.ts` into the deck's `components/` folder. Slidev registers `<LivePoll>` and `<JoinQr>` from there; no import is needed.
2. On the Dashboard, copy the Poll's **Slidev snippet** and paste it into a slide, or add `<JoinQr>` to your join slide:

   ```md
   <JoinQr app="https://polls.example.com" theme="dark" />
   ```

   ```md
   ---
   layout: full
   ---

   <LivePoll app="https://polls.example.com" :poll="12" />
   ```

   - `app`: the polling app's URL.
   - `poll`: the Poll's id.

   The component fills its parent. Give it a full-size layout, or wrap it in a sized element.

## Before the talk

1. On the Dashboard, open **Embed Keys** and create a key. Copy it; it is shown once.
2. Open the deck in the browser you'll present from, and go to a slide with a `<LivePoll>`.
3. Paste the key into the small **Embed Key** box in the corner of the slide and press **Save**.

The key is stored in that browser's localStorage for the app's URL, never in the deck source. Every `<LivePoll>` for the same app uses it. The box appears only in the play and presenter views, so it never shows up in an exported PDF.

An Embed Key lasts 24 hours. If it expires or is revoked, the slide shows the error with a **Change Embed Key** button; press it and paste a new key.

## During the talk

Reaching a `<LivePoll>` slide activates its Poll, which closes whichever Poll was active before. Activation is idempotent, so the presenter and audience windows both sending it is fine. Leaving the slide leaves the Poll active; activate the next Poll, or close it from the Dashboard or the Presenter View.

Without a key, or in a published deck, the Embed still shows results read-only and respects Hidden Results.

## Requirements

Written against Slidev 53. It uses `onSlideEnter`, `onSlideLeave`, `useIsSlideActive`, `useSlideContext` (`$renderContext`) and `useNav` (`isPrintMode`) from `@slidev/client`.
