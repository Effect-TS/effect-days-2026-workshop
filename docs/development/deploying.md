# Deploying to Cloudflare

For maintainers deploying the production stack, managing production secrets, or tearing down resources after the workshop.

## Production stage

`apps/workshop/alchemy.run.ts` defines the `--stage prod` stage. It stores Alchemy state on Cloudflare through `Cloudflare.state()`, loads secrets from the `prod` environment of Infisical project `effect-days-2026-workshop-x6rz`, and attaches the custom domain in `WORKSHOP_DOMAIN`, which is `workshop.effect.website`.

## Cloudflare Access and Infisical secrets

In production, `apps/workshop/src/server/FacilitatorAccess.ts` puts Cloudflare Access in front of `/api/facilitator`, `/api/live/presentations`, and `/dashboard`, which includes the Presenter View. Login uses an email one-time PIN with 24-hour sessions. Everything else stays public.

The Worker verifies the Cloudflare Access JWT on Facilitator requests. The `CLOUDFLARE_ACCESS_AUD` audience comes from the Access application Alchemy creates.

Add these secrets to the `prod` environment of Infisical project `effect-days-2026-workshop-x6rz`:

- `JOIN_CODE` sets the starting Join Code saved when a fresh Durable Object starts. See [running locally](./running-locally.md#join-code-and-environment-variables).
- `PARTICIPANT_COOKIE_KEY` is the secret key that signs Participant cookies.
- `FACILITATOR_EMAILS` is a comma-separated list of Facilitator email addresses.
- `CLOUDFLARE_ACCESS_TEAM_DOMAIN` is your Zero Trust team domain, such as `<team>.cloudflareaccess.com`.
- `WORKSHOP_DOMAIN` is the custom domain the Worker serves and Cloudflare Access protects, such as `workshop.effect.website`. `alchemy dev` doesn't use it.

Along with Workers permissions, the Cloudflare API token needs Access edit permissions for applications and policies, and for identity providers.

## First manual deploy

Configure both Alchemy profiles and run the deploy script:

```sh
pnpm --filter @workshop/app exec alchemy profile edit --add Cloudflare
pnpm --filter @workshop/app exec alchemy profile edit --add Infisical
pnpm run deploy -- --stage prod
```

Use `pnpm run deploy`, not `pnpm deploy`, which is a built-in pnpm command.

## CI deploys

`.github/workflows/deploy.yml` triggers on pushes to `main` and manual `workflow_dispatch`. It runs `pnpm install --frozen-lockfile`, `pnpm check`, and `pnpm test`, then deploys with `pnpm run deploy -- --stage prod --yes`. That deploy step reads the repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `INFISICAL_IDENTITY_ID`.

CI cannot answer Alchemy's approval prompt, so it passes `--yes` and applies the whole plan, deletions included. Run `pnpm --filter @workshop/app exec alchemy plan --stage prod` before merging a change that removes resources.

## Teardown

After the workshop, remove the Worker, Durable Object, and Access resources with:

```sh
pnpm --filter @workshop/app exec alchemy destroy --stage prod
```
