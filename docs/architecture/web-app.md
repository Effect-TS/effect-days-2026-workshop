# Web app structure

Read this alongside [effect-guidance.md](../agents/effect-guidance.md#effect-ui) before adding files or moving code in [`apps/workshop/src/web/`](../../apps/workshop/src/web/). Where the Effect UI guides and this document disagree, this document wins.

## Root and pages

- [`App.ts`](../../apps/workshop/src/web/App.ts), [`routes.ts`](../../apps/workshop/src/web/routes.ts), and [`main.ts`](../../apps/workshop/src/web/main.ts) live at the root of `apps/workshop/src/web/`.
- [`pages/`](../../apps/workshop/src/web/pages/) mirrors the URLs, dropping `:param` segments: `pages/join/`, `pages/dashboard/`, `pages/dashboard/participants/`, `pages/dashboard/presenter-tokens/`, `pages/dashboard/polls/results/`, and `pages/dashboard/presentations/present/`. There are no feature folders.
- `pages/` has no barrel file.

## Shared folders and aliases

Shared code lives in five top-level folders:

- [`commands/`](../../apps/workshop/src/web/commands/) for Commands that several pages run
- [`services/`](../../apps/workshop/src/web/services/)
- [`components/`](../../apps/workshop/src/web/components/)
- [`domain/`](../../apps/workshop/src/web/domain/)
- [`queries/`](../../apps/workshop/src/web/queries/)

Each shared folder has an `index.ts` barrel. Import from it through the subpath aliases in [`apps/workshop/package.json`](../../apps/workshop/package.json): `#commands`, `#services`, `#components`, `#domain`, and `#queries`, plus `#routes` for `routes.ts`. These folders never import each other in a cycle.

## Splitting components and pages

Keep a component or page in a single file until its non-view roles pass about 150 lines or the whole file passes about 500 lines.

Once it crosses either threshold, move it into a folder with one file per role it uses: `definition.ts`, `init.ts`, `commands.ts`, `update.ts`, `subscriptions.ts`, and `view.ts`. Add a file named for the component or page that assembles those pieces and provides its dependency layer:

- [`pages/dashboard/presentations/present/`](../../apps/workshop/src/web/pages/dashboard/presentations/present/) uses all six role files, assembled by [`PresenterPage.ts`](../../apps/workshop/src/web/pages/dashboard/presentations/present/PresenterPage.ts).
- [`pages/dashboard/`](../../apps/workshop/src/web/pages/dashboard/) and [`pages/join/`](../../apps/workshop/src/web/pages/join/) have no subscriptions, so they omit `subscriptions.ts` and assemble the other five roles in [`DashboardPage.ts`](../../apps/workshop/src/web/pages/dashboard/DashboardPage.ts) and [`ParticipantPage.ts`](../../apps/workshop/src/web/pages/join/ParticipantPage.ts).

Define view pieces used only by that component or page as fragments of its definition, named in `lowerCamelCase`, such as [`badges.ts`](../../apps/workshop/src/web/pages/dashboard/badges.ts) and [`pollTable.ts`](../../apps/workshop/src/web/pages/dashboard/pollTable.ts) in `pages/dashboard/`, or [`card.ts`](../../apps/workshop/src/web/pages/join/card.ts) and [`results.ts`](../../apps/workshop/src/web/pages/join/results.ts) in `pages/join/`.

## Tests

Stories, Scenes, Plays, command tests, and unit tests sit beside their sources. Shared test fixtures live in [`apps/workshop/src/web/testing/`](../../apps/workshop/src/web/testing/).
