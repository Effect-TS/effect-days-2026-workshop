# Afternoon workshop slide deck

The `@workshop/slides` Slidev deck for "Agent-Ready Effect", the Effect Days 2026 afternoon workshop by Max Brown. Use this guide to run, edit, or export the deck.

## Running the deck

Run these commands from the repository root with `pnpm`:

```sh
pnpm dev:slides
```

`pnpm dev:slides` runs `pnpm --filter @workshop/slides dev`, which starts `slidev --open` and opens the deck in your browser.

Build or export the deck with the scripts in `apps/slides/package.json`:

```sh
pnpm --filter @workshop/slides build   # slidev build
pnpm --filter @workshop/slides export  # slidev export
```

## Deck layout

- `slides.md` is the main entry point. Its headmatter sets the dark theme, a `16/9` aspect ratio at a `1280` canvas width, `Inter` and `JetBrains Mono` fonts with `provider: none`, `@workshop/slidev-addon`, and `workshopApp: https://workshop.effect.website`. Inline slides cover setup and pre-flight, the intro, live join and Polls, Lectures 1 and 2, Exercise 1, and the first two slides of Lecture 3. The rest of the deck comes in through `src:` imports.
- `pages/` contains separate Markdown files that `slides.md` pulls in with Slidev `src:` frontmatter, such as `src: ./pages/telemetry/02-name-the-boundary.md`. It holds four folders: `pages/telemetry/` for the rest of Lecture 3, Exercise 2, and the break; `pages/durable/` for Lecture 4 and Exercise 3; `pages/runtime/` for Lecture 5 and Exercise 4; and `pages/closing/` for the closing thank-you slide.
- `components/` has Vue components that Slidev auto-registers, plus the TypeScript data modules `AgentLoopData.ts`, `fiberParent.ts`, `layerSwap.ts`, and `sequence.ts`. Interactive visual components bind a `step` prop to Slidev's `$clicks` with `:step="$clicks"`, paired with `clicks: N` in the slide's YAML block.
- `layouts/default.vue` is the default slide layout, set by `defaults.layout: default`. It renders the side rails, the top header with `EffectLogo`, the workshop title, and a zero-padded slide number.
- `style.css` defines the `:root` theme tokens, `@font-face` rules for the self-hosted `.woff2` fonts in `public/fonts/`, and the slide classes `frame`, `hero`, `setup`, `code`, and `live-poll-slide`. In `:root`, those tokens cover zinc surfaces `--bg`, `--card`, and `--muted-surface`; text colors `--fg`, `--fg-2`, `--muted`, and `--subtle`; borders `--border` and `--border-strong`; and the emerald accent `--brand`.
- `public/` stores static assets, including `favicon.svg`, `max-brown.jpg`, and the fonts in `public/fonts/`.

## Live Polls

The deck lists `@workshop/slidev-addon` under `addons:` in `slides.md` and points `workshopApp` at `https://workshop.effect.website`. Slide 1 renders `<WorkshopSetup />` so you can enter a Presenter Token and choose a Presentation. Later slides render `<JoinQr />`, `<LivePollStatus>`, and `<LivePoll>`.

See [packages/slidev-addon/README.md](../../packages/slidev-addon/README.md) for component options, Presenter Token setup, and how the deck calls the workshop API.

## Speaker notes

Speaker notes sit at the bottom of a slide inside HTML comments (`<!-- ... -->`). Interactive slides mark click transitions with `[click]` cues that match the slide's `clicks` count.

## Related docs

- [Afternoon session plan](../../docs/workshops/afternoon/README.md)
- [Lecture 3 telemetry outline](../../docs/internal/lectures/3-telemetry.md)
- [Lecture 4 durable workflows outline](../../docs/internal/lectures/4-durable-workflows.md)
- [Lecture 5 durable runtime outline](../../docs/internal/lectures/5-durable-runtime.md)
