# Documentation index

Index of every doc under `docs/`. Humans start at the root [README.md](../README.md); coding agents start at [AGENTS.md](../AGENTS.md).

## Development

Guides for developers working on the app locally or deploying it.

- [running-locally.md](./development/running-locally.md): Start `pnpm dev`, use the stand-in Facilitator, seed sample data, and manage Join Codes. For contributors and workshop participants.
- [testing-and-checks.md](./development/testing-and-checks.md): Run `pnpm test`, `pnpm check`, formatting, and linting, plus how `TestApp` and `scripts/stack-chains.mjs` work. For contributors and agents.
- [telemetry.md](./development/telemetry.md): Run the local Grafana stack, configure a container runtime or hosted OTLP backend, and set up `gcx`. For contributors and workshop participants.
- [deploying.md](./development/deploying.md): Deploy the `prod` stage to Cloudflare with Access, Infisical secrets, CI deploys, and teardown. For maintainers.
- [migrations.md](./development/migrations.md): Edit SQLite schema files and bump `WORKSHOP_OBJECT_NAME` during development. For contributors and agents.
- [vendored-source.md](./development/vendored-source.md): Update the read-only `.repos/` subtrees when bumping `effect` or `alchemy`. For maintainers.

## Architecture

System layout and frontend rules.

- [overview.md](./architecture/overview.md): Map of packages, apps, the Worker, `WorkshopObject`, `WorkshopRoom`, `RoomChanges`, `LiveUpdates`, tests, and slides. For contributors and agents.
- [web-app.md](./architecture/web-app.md): Folder layout, barrels, path aliases, role splitting, and test placement in `apps/workshop/src/web/`. For frontend contributors and agents.

## Agents

Reference guides written for coding agents.

- [effect-guidance.md](./agents/effect-guidance.md): Which `.repos/effect` docs and Effect UI chapters to read before editing code. For agents.
- [telemetry.md](./agents/telemetry.md): Span naming rules and `gcx` queries against the local Grafana stack. For agents diagnosing runtime issues.

## Workshops

Session plans, service specs, branch tracking, lecture outlines, and participant handouts.

- [workshops/README.md](./workshops/README.md): How workshop material is organized and where the slide deck lives. For presenters and contributors.
- [afternoon/README.md](./workshops/afternoon/README.md): Schedule, learning objectives, lectures, exercises, and open decisions for the afternoon session. For presenters and contributors.
- [afternoon/timed-poll.md](./workshops/afternoon/timed-poll.md): Specification for the Timed Poll service built across Exercises 1 to 4. For presenters and contributors.
- [afternoon/branches.md](./workshops/afternoon/branches.md): Demo and exercise branches, their bases, and expected check results after a rebase. For maintainers and agents.
- [afternoon/lectures/3-telemetry.md](./workshops/afternoon/lectures/3-telemetry.md): Slide outline, visuals, and design decisions for Lecture 3. For presenters.
- [afternoon/exercises/1-timed-poll.md](./workshops/afternoon/exercises/1-timed-poll.md): Participant handout for Exercise 1, building and testing `PollTimer`. For participants and their agents.
- [afternoon/exercises/2-telemetry.md](./workshops/afternoon/exercises/2-telemetry.md): Participant handout for Exercise 2, instrumenting `PollTimer` and diagnosing runtime bugs. For participants and their agents.

## Design

Static UI explorations.

- [design/mockups/dashboard/](./design/mockups/dashboard/): Six standalone HTML mockups exploring Facilitator Dashboard layouts. For designers and frontend contributors.
