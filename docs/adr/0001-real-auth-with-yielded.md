# Real authentication with Yielded Auth

Participants sign in to the live app with GitHub or Google, using `@yielded/auth`. In the local sandbox they sign in with email codes that are printed to the terminal instead of being emailed, and the switch between the two is a single Layer. We chose real authentication over a much smaller "pick a Display Name, get a cookie" flow because the app is meant to be a realistic full-stack Effect example, and authentication is part of what it teaches.

## Considered Options

- **Display Name and cookie, no library.** About 50 lines, no secrets, and it behaves the same live and locally. We rejected it because it doesn't show real authentication.
- **GitHub OAuth in the local sandbox too.** We rejected it because every Participant would need their own OAuth app or a shared callback proxy (`OAuthProxy`), which ties their sandbox to the network and to the live app. The library has no mock OAuth provider.
- **Email codes on the live app.** We rejected it because it needs Cloudflare email sending set up, and codes could land in spam during the Workshop.

## Consequences

- `@yielded/auth` is a `0.1.0-beta` package with one maintainer, so its API may change before the Workshop. Pin an exact version.
- Two different Sign-in Methods count as two Participants. Accounts are never linked by email automatically, and we don't build a linking UI.
- Facilitators are recognised by a verified email in config, not by GitHub handle, so the same rule works with all three Sign-in Methods.
