# Vendored source

For maintainers updating `effect` or `alchemy` versions in `pnpm-workspace.yaml` and keeping `.repos/` in sync.

## What `.repos/` holds

`.repos/` holds read-only `git subtree` copies of Effect in `.repos/effect/` and Alchemy in `.repos/alchemy-effect/`, pinned to the versions in the `pnpm-workspace.yaml` catalog. Coding agents read these trees for real source, tests, and examples instead of guessing APIs. See [Effect guidance](../agents/effect-guidance.md) for what agents consult there.

Never edit files inside `.repos/` and never import from `.repos/` in workspace code.

## Pulling a new release

When you bump `effect` or `alchemy` in `pnpm-workspace.yaml`, start from a clean working tree and pull the matching release tag. Effect uses `effect@<version>`, and Alchemy uses `v<version>`:

```sh
git subtree pull --prefix=.repos/effect https://github.com/Effect-TS/effect.git effect@<version> --squash
git subtree pull --prefix=.repos/alchemy-effect https://github.com/alchemy-run/alchemy-effect.git v<version> --squash
```
