# Afternoon workshop slide deck

For presenters and contributors running, editing, or exporting the `@workshop/slides` Slidev deck for "Agent-Ready Effect", the Effect Days 2026 afternoon workshop by Max Brown.

## Running the deck

Run commands from the repository root with `pnpm`:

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

- `slides.md`: Main entry point. Its headmatter configures the dark theme, `16/9` aspect ratio at `1280` canvas width, `Inter` and `JetBrains Mono` fonts with `provider: none`, `@workshop/slidev-addon`, and `workshopApp: https://workshop.effect.website`. The file holds the setup and pre-flight slides, intro, live join and Poll slides, Lectures 1 and 2, Exercise 1, the opening two slides of Lecture 3, and `src:` imports for the rest of the deck.
- `pages/`: Separate Markdown files pulled into `slides.md` with Slidev `src:` frontmatter such as `src: ./pages/telemetry/02-name-the-boundary.md`. Currently holds the rest of Lecture 3 and Exercise 2 under `pages/telemetry/`.
- `components/`: Vue components auto-registered by Slidev, plus TypeScript data modules `AgentLoopData.ts`, `fiberParent.ts`, `layerSwap.ts`, and `sequence.ts`. Interactive visual components take a `step` prop bound to Slidev's `$clicks` via `:step="$clicks"`, paired with `clicks: N` in the slide's YAML block.
- `layouts/default.vue`: Default slide layout set by `defaults.layout: default`. Renders the side rails, top header with `EffectLogo`, workshop title, and zero-padded slide number.
- `style.css`: Theme tokens in `:root`, `@font-face` rules for the self-hosted `.woff2` fonts in `public/fonts/`, and slide classes `frame`, `hero`, `setup`, `code`, and `live-poll-slide`. The `:root` tokens define zinc surfaces `--bg`, `--card`, and `--muted-surface`, text colors `--fg`, `--fg-2`, `--muted`, and `--subtle`, borders `--border` and `--border-strong`, and the emerald accent `--brand`.
- `public/`: Static assets including `favicon.svg`, `max-brown.jpg`, and the fonts in `public/fonts/`.

## Live Polls

The deck lists `@workshop/slidev-addon` under `addons:` in `slides.md` and points `workshopApp` at `https://workshop.effect.website`. Slide 1 renders `<WorkshopSetup />` for entering a Presenter Token and choosing a Presentation. Later slides render `<JoinQr />`, `<LivePollStatus>`, and `<LivePoll>`.

See [packages/slidev-addon/README.md](../../packages/slidev-addon/README.md) for component options, Presenter Token setup, and how the deck calls the workshop API.

## Speaker notes

Speaker notes sit at the bottom of a slide inside HTML comments (`<!-- ... -->`). Interactive slides mark click transitions with `[click]` cues that match the slide's `clicks` count.

## Related docs

- [Afternoon session plan](../../docs/workshops/afternoon/README.md)
- [Lecture 3 telemetry outline](../../docs/workshops/afternoon/lectures/3-telemetry.md)
- [Slidev addon docs](../../packages/slidev-addon/README.md)
