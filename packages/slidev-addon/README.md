# Workshop components for Slidev

- `WorkshopSetup.vue`: the deck's setup slide. Enter the Presenter Token and pick the Presentation once; every other component uses them.
- `LivePoll.vue`: shows a Poll's question and live results. Reaching the slide in the play or presenter view makes the Poll the Active Poll, and leaving the slide closes it. Previews, the overview, and printing or exporting the deck never activate it.
- `LivePollStatus.vue`: a pill that shows whether a Poll is Live, Closed, or Not open, based on the status `<LivePoll>` streams. Put it anywhere on the same slide, such as the header.
- `JoinQr.vue`: shows the Workshop's join QR code.

## Set up a deck

1. Add the components to the deck. Because this folder is a Slidev addon, Slidev registers every component in `components/` automatically, so you don't need to import them.
   - A deck in this repo, like `apps/slides`, adds `"@workshop/slidev-addon": "workspace:*"` as a dependency and lists the addon in its headmatter:

     ```yaml
     ---
     addons:
       - "@workshop/slidev-addon"
     ---
     ```

   - A deck outside this repo can copy the files from `components/` into its own `components/` folder and add `uqr` as a dependency for `JoinQr.vue`. Installing the addon package brings `uqr` along.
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

4. Add a `<LivePoll>` for each Poll, numbered from 1 in the Dashboard's order for the Presentation, and put a `<JoinQr>` on your join slide:

   ```md
   ---
   layout: full
   ---

   <LivePoll :poll="2" />
   ```

   ```md
   <JoinQr />
   ```

   Both fill their parent. Give them a full-size layout, or wrap them in a sized element. `<LivePoll>` centers the results in the space below the question.

   Both target a dark slide. When the deck defines CSS variables for `--fg`, `--fg-2`, `--muted`, `--subtle`, `--border`, `--border-strong`, and `--brand`, the components use them; otherwise they fall back to zinc and emerald.

## Before the talk

1. On the Dashboard, open **Presenter Tokens** and create a token. Copy it right away, because the Dashboard only shows it once.
2. Open the setup slide in the browser you'll present from.
3. Paste the token and press **Save**, then pick the Presentation. The slide lists its Polls with the `<LivePoll>` that shows each one, so you can check them against the deck.

The browser stores the token and Presentation in localStorage under the app's URL, never in the deck source. The presenter and audience windows share them. Because the form only renders in the play and presenter views, it never appears in an exported PDF.

A Presenter Token lasts 24 hours. If it expires or gets revoked, the slides tell you. Go back to the setup slide, press **Change**, and paste a new token.

## During the talk

When you reach a `<LivePoll>` slide, it fetches the Presentation again and activates the Poll at that position, which closes whichever Poll was active before. Reordering Polls on the Dashboard changes which slide shows which Poll. Activation is idempotent, so it's fine if both the presenter and audience windows send it. Leaving the slide closes the Poll again, so participants can't answer it after you move on. Only a window that opened the Poll will close it. If you flip past a `<LivePoll>` slide before it opens its Poll, any Poll opened from the Dashboard stays open. Closing is idempotent too.

`<LivePoll>` needs the token to find its Poll, so any deck opened without setup, such as a published deck or an export from another browser, shows no results.

## How it talks to the app

The deck calls the app's API directly without iframes. Both kinds of endpoints answer CORS requests from any origin.

- Authenticated endpoints in `workshopDeck.ts` take the Presenter Token as a bearer token: `GET /api/deck/presentations` lists the Presentations, `POST /api/deck/polls/:pollId/activate` activates a Poll, `POST /api/deck/polls/:pollId/close` closes a Poll when leaving a slide, and `GET /api/deck/join` reads the Join Code.
- The public endpoint `GET /api/live/polls/:pollId` streams a Poll's results as Server-Sent Events and sends the current results first on every connection. `<LivePoll>` follows it with an `EventSource` while its slide is showing, and reconnects when the page returns after being hidden. If the stream closes because the Poll was deleted, `<LivePoll>` stops and looks the Poll up again. `deckResults.ts` decodes each event.

## Requirements

Written against Slidev 53. It uses `onSlideEnter`, `onSlideLeave`, `useIsSlideActive`, `useSlideContext` (`$renderContext`), `useNav` (`isPrintMode`) and `configs` from `@slidev/client`, and `uqr` for the QR code.
