# Web app structure

For anyone editing [`apps/workshop/src/web/`](../../apps/workshop/src/web/). Read this alongside [effect-guidance.md](../agents/effect-guidance.md#effect-ui) before adding files or moving code; where the Effect UI guides and this document disagree, this document wins.

## Root and pages

- [`App.ts`](../../apps/workshop/src/web/App.ts) and [`routes.ts`](../../apps/workshop/src/web/routes.ts) live at the root of `apps/workshop/src/web/`.
- [`pages/`](../../apps/workshop/src/web/pages/) mirrors the URLs. There are no feature folders.
- `pages/` has no barrel file.

## Shared folders and aliases

Shared code lives in five top-level folders:

- [`commands/`](../../apps/workshop/src/web/commands/) for Commands that several pages run
- [`services/`](../../apps/workshop/src/web/services/)
- [`components/`](../../apps/workshop/src/web/components/)
- [`domain/`](../../apps/workshop/src/web/domain/)
- [`queries/`](../../apps/workshop/src/web/queries/)

Each shared folder has an `index.ts` barrel, imported through its subpath alias in [`apps/workshop/package.json`](../../apps/workshop/package.json): `#commands`, `#services`, `#components`, `#domain` and `#queries`, plus `#routes` for `routes.ts`. These folders never import each other in a cycle.

## Splitting components and pages

Keep a component or page in a single file until its non-view roles pass about 150 lines or the whole file passes about 500 lines.

Once it crosses that threshold, move it into a folder with one file per role: `definition.ts`, `init.ts`, `commands.ts`, `update.ts`, `subscriptions.ts` and `view.ts`, plus a file named for the component or page that only assembles them, as [`pages/dashboard/`](../../apps/workshop/src/web/pages/dashboard/) does with [`DashboardPage.ts`](../../apps/workshop/src/web/pages/dashboard/DashboardPage.ts).

View pieces used only by that component or page are fragments of its definition, named in `lowerCamelCase`.

## Tests

Stories, Scenes, Plays and command tests sit beside their sources. Shared test fixtures live in [`apps/workshop/src/web/testing/`](../../apps/workshop/src/web/testing/).
