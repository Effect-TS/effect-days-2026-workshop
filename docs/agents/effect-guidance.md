# Effect and Alchemy guidance

For agents writing or changing Effect, Effect UI or Alchemy code in this repo. Read the relevant sections before editing code, and look up APIs in `.repos/` instead of guessing or searching the web.

## Core Effect

Read [`.repos/effect/LLMS.md`](../../.repos/effect/LLMS.md) first and follow it. For any API you are unsure of, read its source, tests and examples in `.repos/effect/`:

- [`.repos/effect/packages/effect/`](../../.repos/effect/packages/effect/)
- [`.repos/effect/packages/platform/`](../../.repos/effect/packages/platform/)
- [`.repos/effect/packages/sql/`](../../.repos/effect/packages/sql/)
- [`.repos/effect/packages/ui/`](../../.repos/effect/packages/ui/)
- [`.repos/effect/ai-docs/`](../../.repos/effect/ai-docs/)

## Effect UI

The web app follows the guides in [`.repos/effect/ai-docs/src/90_ui/`](../../.repos/effect/ai-docs/src/90_ui/) as its baseline, not only as API reference. Where those guides and this repo's layout disagree, [web-app.md](../architecture/web-app.md) wins (for example, shared Commands live in `commands/`, and a large component is split by role).

Before changing `apps/workshop/src/web/`, read these three files first:

1. [`.repos/effect/ai-docs/src/90_ui/index.md`](../../.repos/effect/ai-docs/src/90_ui/index.md)
2. [`.repos/effect/ai-docs/src/90_ui/01_basics/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/01_basics/LLMS.md)
3. [`.repos/effect/ai-docs/src/90_ui/02_composition/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/02_composition/LLMS.md), with project structure in [`70_project-structure.ts`](../../.repos/effect/ai-docs/src/90_ui/02_composition/70_project-structure.ts)

Then read the `LLMS.md` for each chapter your change touches:

| Topic                                  | Chapter guides                                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headless components and the kit        | [`03_headless/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/03_headless/LLMS.md), [`11_kit/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/11_kit/LLMS.md) |
| Data and stream queries                | [`04_data/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/04_data/LLMS.md)                                                                                   |
| Owning state, forms and files          | [`05_state/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/05_state/LLMS.md), [`06_forms/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/06_forms/LLMS.md)   |
| Mounts, page-wide keys, canvas and SVG | [`07_browser/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/07_browser/LLMS.md)                                                                             |
| Routes and URLs                        | [`08_routing/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/08_routing/LLMS.md)                                                                             |
| Stories, Scenes and Plays              | [`10_testing/LLMS.md`](../../.repos/effect/ai-docs/src/90_ui/10_testing/LLMS.md)                                                                             |

## Debugging the running web app

`pnpm dev` starts `effect-ui-devtools` alongside the app and serves the `effect-ui` MCP server configured in [`.mcp.json`](../../.mcp.json) at `http://127.0.0.1:4774/mcp`. Use it to inspect the running web app's message log. It refuses connections when `pnpm dev` is not running.

For server and browser traces, logs and metrics from `pnpm dev`, see [telemetry.md](./telemetry.md).

## Alchemy

For infrastructure changes in [`apps/workshop/alchemy.run.ts`](../../apps/workshop/alchemy.run.ts), read the vendored Alchemy source and examples in `.repos/alchemy-effect/`:

- [`.repos/alchemy-effect/packages/cloudflare/`](../../.repos/alchemy-effect/packages/cloudflare/)
- [`.repos/alchemy-effect/examples/`](../../.repos/alchemy-effect/examples/)
