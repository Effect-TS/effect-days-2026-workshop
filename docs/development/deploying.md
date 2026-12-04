# Deploying to Cloudflare

For maintainers deploying the production stack, managing production secrets, or tearing down resources after the workshop.

## Production stage

The `--stage prod` stage (configured in `apps/workshop/alchemy.run.ts`) stores Alchemy state on Cloudflare (`Cloudflare.state()`), loads secrets from Infisical (`effect-days-2026-workshop-x6rz`, environment `prod`), and attaches the custom domain named by `WORKSHOP_DOMAIN` (`workshop.effect.website`).

## Cloudflare Access and Infisical secrets

Production places Cloudflare Access in front of `/dashboard` (which includes the Presenter View), `/api/facilitator`, and `/api/live/presentations`, with an email one-time PIN login and 24-hour sessions (`apps/workshop/src/server/FacilitatorAccess.ts`). Everything else stays public.

The Worker verifies the Cloudflare Access JWT on Facilitator requests. The application audience (`CLOUDFLARE_ACCESS_AUD`) comes from the Access application Alchemy creates.

Configure these secrets in Infisical (`effect-days-2026-workshop-x6rz` / `prod`):

- `JOIN_CODE`: the starting Join Code stored when a fresh Durable Object starts (see [running locally](./running-locally.md#join-code-and-environment-variables)).
- `PARTICIPANT_COOKIE_KEY`: secret key used to sign Participant cookies.
- `FACILITATOR_EMAILS`: the two Facilitators' email addresses, comma separated.
- `CLOUDFLARE_ACCESS_TEAM_DOMAIN`: the Zero Trust team domain, e.g. `<team>.cloudflareaccess.com`.
- `WORKSHOP_DOMAIN`: the custom domain the Worker serves and Cloudflare Access protects, e.g. `workshop.effect.website`. `alchemy dev` doesn't use it.

The Cloudflare API token needs Access edit permissions (applications and policies, identity providers) in addition to Workers permissions.

## First manual deploy

Configure both Alchemy profiles and run the deploy script:

```sh
pnpm --filter @workshop/app exec alchemy profile edit --add Cloudflare
pnpm --filter @workshop/app exec alchemy profile edit --add Infisical
pnpm run deploy -- --stage prod
```

Use `pnpm run deploy`, not `pnpm deploy`, which is a built-in pnpm command.

## CI deploys

`.github/workflows/deploy.yml` runs on pushes to `main` and on manual `workflow_dispatch`. It runs `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm test`, and then deploys with `pnpm run deploy -- --stage prod --yes` using the repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `INFISICAL_IDENTITY_ID`.

CI cannot answer Alchemy's approval prompt, so it passes `--yes` and applies the whole plan, deletions included. Run `pnpm --filter @workshop/app exec alchemy plan --stage prod` before merging a change that removes resources.

## Teardown

After the workshop, remove the Worker, Durable Object, and Access resources with:

```sh
pnpm --filter @workshop/app exec alchemy destroy --stage prod
```
