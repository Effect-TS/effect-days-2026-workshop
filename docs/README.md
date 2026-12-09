# Documentation index

This index lists every doc under `docs/`. Humans should start at the root [README.md](../README.md), and coding agents should start at [AGENTS.md](../AGENTS.md).

## Development

Guides for developers working on the app locally or deploying it.

- [running-locally.md](./development/running-locally.md): Start `pnpm dev`, use the stand-in Facilitator, seed sample data, and manage Join Codes. For contributors and workshop participants.
- [testing-and-checks.md](./development/testing-and-checks.md): Run `pnpm test`, `pnpm check`, formatting, and linting, and see how `TestApp` and `scripts/stack-chains.mjs` work. For contributors and agents.
- [telemetry.md](./development/telemetry.md): Run the local Grafana stack, configure a container runtime or hosted OTLP backend, and set up `gcx`. For contributors and workshop participants.
- [deploying.md](./development/deploying.md): Deploy the `prod` stage to Cloudflare with Access and Infisical secrets, run CI deploys, and tear down a deployment. For maintainers.
- [migrations.md](./development/migrations.md): Edit SQLite schema files and bump `WORKSHOP_OBJECT_NAME` during development. For contributors and agents.
- [vendored-source.md](./development/vendored-source.md): Update the read-only `.repos/` subtrees when bumping `effect` or `alchemy`. For maintainers.

## Architecture

System layout and frontend rules.

- [overview.md](./architecture/overview.md): Map of packages, apps, the Worker, `WorkshopObject`, `WorkshopRoom`, `RoomChanges`, `LiveUpdates`, tests, and slides. For contributors and agents.
- [web-app.md](./architecture/web-app.md): Folder layout, barrels, path aliases, role splitting, and test placement in `apps/workshop/src/web/`. For frontend contributors and agents.

## Agents

Reference guides for coding agents.

- [effect-guidance.md](./agents/effect-guidance.md): Which `.repos/effect` docs and Effect UI chapters to read before editing code. For agents.
- [telemetry.md](./agents/telemetry.md): Span naming rules and `gcx` queries against the local Grafana stack. For agents diagnosing runtime issues.

## Workshops

Session plans, branch tracking, and participant handouts. Each session gets its own folder under `docs/workshops/`, with the session plan in `README.md`, the exercise handouts in `exercises/`, and any demo handouts beside the plan. The Slidev deck lives in [apps/slides/](../apps/slides/README.md).

- [afternoon/README.md](./workshops/afternoon/README.md): Schedule, learning objectives, lectures, and exercises for the afternoon session. For presenters and contributors.
- [afternoon/branches.md](./workshops/afternoon/branches.md): Demo and exercise branches, their bases, and expected check results after a rebase. For maintainers and agents.
- [afternoon/lsp-demo.md](./workshops/afternoon/lsp-demo.md): Follow-along handout for the Lecture 1 live demo on `demo/lsp-bugs`. For participants.
- [afternoon/exercises/1-timed-poll.md](./workshops/afternoon/exercises/1-timed-poll.md): Participant handout for Exercise 1 on building and testing `PollTimer`. For participants and their agents.
- [afternoon/exercises/2-telemetry.md](./workshops/afternoon/exercises/2-telemetry.md): Participant handout for Exercise 2 on instrumenting `PollTimer` and diagnosing runtime bugs. For participants and their agents.
- [afternoon/exercises/3-workflow.md](./workshops/afternoon/exercises/3-workflow.md): Participant handout for Exercise 3 on migrating the Timed Poll to a Workflow. For participants and their agents.
- [afternoon/exercises/4-cluster.md](./workshops/afternoon/exercises/4-cluster.md): Participant handout for Exercise 4 on backing the Workflow with Effect Cluster. For participants and their agents.

## Internal

Planning notes from building the workshop. Participants don't need them, and parts are out of date. Where they disagree with the deck or a handout, the deck and the handout win.

- [internal/README.md](./internal/README.md): What this folder holds and how far to trust it. For presenters and maintainers.
- [internal/timed-poll.md](./internal/timed-poll.md): The original specification for the Timed Poll service. For presenters and maintainers.
- [internal/lectures/3-telemetry.md](./internal/lectures/3-telemetry.md): Slide outline and spike results for Lecture 3. For presenters.
- [internal/lectures/4-durable-workflows.md](./internal/lectures/4-durable-workflows.md): Slide outline and settled questions for Lecture 4. For presenters.
- [internal/lectures/5-durable-runtime.md](./internal/lectures/5-durable-runtime.md): Slide outline, the engine decision, and the Exercise 4 timing run for Lecture 5. For presenters.
