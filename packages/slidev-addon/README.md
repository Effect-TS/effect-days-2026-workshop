# Workshop components for Slidev

- `WorkshopSetup.vue`: the deck's setup slide. Enter the Presenter Token and pick the Presentation once; every other component uses them.
- `LivePoll.vue`: shows a Poll's question and live results. When you reach the slide in the play or presenter view, it makes the Poll the Active Poll, and leaving the slide closes it. Previews, the overview, and printing or exporting the deck never activate it.
- `LivePollStatus.vue`: a pill showing whether a Poll is open (Live, Closed or Not open), from the status its `<LivePoll>` streams. Put it anywhere on the same slide, such as the header.
- `JoinQr.vue`: shows the Workshop's join QR code.

## Set up a deck

1. Add the components to the deck. This folder is a Slidev addon, and Slidev registers every component in its `components/` folder; no import is needed.
   - A deck in this repo, like `apps/slides`, adds the addon as a dependency (`"@workshop/slidev-addon": "workspace:*"`) and lists it in its headmatter:

     ```yaml
     ---
     addons:
       - "@workshop/slidev-addon"
     ---
     ```

   - A deck elsewhere can copy the files in `components/` into its own `components/` folder instead, and add `uqr` to its dependencies: `JoinQr.vue` draws the QR code with it. The addon package brings `uqr` itself.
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
   <JoinQr />
   ```

   Both fill their parent. Give them a full-size layout, or wrap them in a sized element. `<LivePoll>` centres the results in the space below the question.

   Both are styled for a dark slide. They take their colors from the deck's CSS variables when it defines them (`--fg`, `--fg-2`, `--muted`, `--subtle`, `--border`, `--border-strong`, `--brand`), with zinc and emerald fallbacks.

## Before the talk

1. On the Dashboard, open **Presenter Tokens** and create a token. Copy it; it is shown once.
2. Open the deck in the browser you'll present from, on the setup slide.
3. Paste the token and press **Save**, then pick the Presentation. The slide lists its Polls with the `<LivePoll>` that shows each one, so you can check them against the deck.

The token and the Presentation are stored in that browser's localStorage for the app's URL, never in the deck source. The presenter and audience windows share them. The form appears only in the play and presenter views, so it never shows up in an exported PDF.

A Presenter Token lasts 24 hours. If it expires or is revoked, the slides say so; go back to the setup slide, press **Change** and paste a new token.

## During the talk

Reaching a `<LivePoll>` slide reads the Presentation again, then activates the Poll at that position, which closes whichever Poll was active before. Reordering Polls on the Dashboard changes which slide shows which Poll. Activation is idempotent, so the presenter and audience windows both sending it is fine. Leaving the slide closes the Poll again, so participants can't answer it after you move on. Only a window that opened the Poll closes it: flipping past a `<LivePoll>` slide quickly, before it opened its Poll, leaves a Poll opened from the Dashboard alone. Closing is idempotent too.

A `<LivePoll>` needs the token to find its Poll, so a deck opened without the setup (a published deck, or an export from another browser) shows no results.

## How it talks to the app

The deck calls the app's API directly; there are no iframes. Both kinds of endpoint answer CORS requests from any origin.

- With the Presenter Token as a bearer token (`workshopDeck.ts`): `GET /api/deck/presentations` lists the Presentations, `POST /api/deck/polls/:pollId/activate` makes a Poll active, and `GET /api/deck/join` reads the Join Code.
- Public: `GET /api/live/polls/:pollId` streams a Poll's results as Server-Sent Events, starting with the current results on every connection. `<LivePoll>` follows it with an `EventSource` while its slide is showing, and reconnects when the page comes back after being hidden for a while. When the stream closes because its Poll was deleted, it stops and looks the Poll up again. `deckResults.ts` decodes each event.

## Requirements

Written against Slidev 53. It uses `onSlideEnter`, `onSlideLeave`, `useIsSlideActive`, `useSlideContext` (`$renderContext`), `useNav` (`isPrintMode`) and `configs` from `@slidev/client`, and `uqr` for the QR code.
