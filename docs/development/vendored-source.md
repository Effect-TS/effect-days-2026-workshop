# Vendored source

For maintainers updating `effect` or `alchemy` versions in `pnpm-workspace.yaml` and keeping `.repos/` in sync.

## What `.repos/` holds

`.repos/` holds read-only `git subtree` copies of Effect (`.repos/effect/`) and Alchemy (`.repos/alchemy-effect/`) pinned to the versions installed by the `pnpm-workspace.yaml` catalog. Coding agents read these trees for real source, tests, and examples instead of guessing APIs. See [Effect guidance](../agents/effect-guidance.md) for what agents consult there.

Never edit files inside `.repos/` and never import from `.repos/` in workspace code.

## Pulling a new release

When you bump `effect` or `alchemy` in `pnpm-workspace.yaml`, pull the matching release tag (`effect@<version>` for Effect, `v<version>` for Alchemy) from a clean working tree:

```sh
git subtree pull --prefix=.repos/effect https://github.com/Effect-TS/effect.git effect@<version> --squash
git subtree pull --prefix=.repos/alchemy-effect https://github.com/alchemy-run/alchemy-effect.git v<version> --squash
```
