# ADR 0004: apps.regno.ai signs in with Regno at auth.regno.ai

- Status: Accepted (owner, 2026-12-15: "Apps is supposed to use auth.regno.ai")
- Ticket: #17. The apps.regno.ai part of regno-ai #349. Follows regno-ai's
  [regno-oidc decision record](https://github.com/johnyeboahregno/regno-ai/blob/master/docs/architecture/regno-oidc.md).
- Supersedes [ADR 0001](0001-mothership-sso.md) and [ADR 0002](0002-gate-at-traefik.md) for this app.

## Context
apps.regno.ai signed in through the Mothership web gate: a Traefik `forwardAuth` asked the Mothership about every request, and
the Mothership kept a per-app allow-list. regno-oidc (auth.regno.ai) now replaces that for every Regno app, so that sign-in no
longer depends on the Mothership and accounts and app access live in one place. familychat already uses it (regno-chats #26).

## Decision
1. **The app is an OpenID Connect client of auth.regno.ai**, registered as `apps` in `invite` mode: only its members get in, and
   regno-oidc checks that on every sign-in. Authorization code with PKCE (S256), `client_secret_basic`, scopes `openid email`.
2. **The client is familychat's, copied unchanged** (`src/lib/server/oidc.ts`, with its tests), so both apps sign in the same way.
   It checks the ID token's RS256 signature against the issuer's keys, the issuer, audience, expiry, nonce and a verified email.
   No new dependencies.
3. **The app keeps its own session:** a host-only, `HttpOnly`, `Secure`, `SameSite=Lax` cookie (`__Host-regno_apps`) with the
   subject and email, signed with a key derived from `SESSION_SECRET`, for 8 hours (`SESSION_HOURS`). Removing someone at
   auth.regno.ai takes effect when that session ends or they sign out.
4. **Without a session**, a page visit goes to `/login/regno` (and so to auth.regno.ai); other requests (the dashboard's event
   stream, any fetch) get 401. Public: `/healthz`, `/holding`, the sign-in routes, `/signed-out`, `/logout`, and the static
   files (icons, the web-app manifest, `/_app`), which are served before the check. Missing settings answer 503.
5. **Sign out** clears the app's session (`POST /logout`, same-origin only), then sends the browser to auth.regno.ai's
   `/session/end` with the app's registered post-logout address, `https://apps.regno.ai/signed-out`. auth.regno.ai asks
   "Sign out of Regno?", which signs the browser out of every Regno app, then returns here. Only clearing the app's session
   would sign the person straight back in.
6. **The Traefik gate is removed**: no `gate` or `gate-headers` middlewares, no `/_regno/gate/exchange` route, and no separate
   ingress for the install files (with no gate they are reachable through the one ingress anyway). The Mothership's
   `app_access` list for `apps` is no longer read.

## Consequences
- apps.regno.ai depends on auth.regno.ai, not the Mothership. If auth.regno.ai is down, nobody can sign in; people already signed
  in keep their session until it ends.
- Two Secrets are needed: `regno-apps-oidc` (`issuer`, `client-id`, `client-secret`, the secret printed once by
  `regno-oidc-admin add-app`) and `regno-apps-session` (`session-secret`). They are created at deploy time and never stored in
  the repository.
- The browser tests run the real sign-in round trip against a fake issuer (`tests/e2e/fake-issuer.mjs`).

## Alternatives considered
- **A regno-oidc gate at Traefik or Caddy** (as regno-ai #348 plans for code.regno.ai): useful for apps that cannot do OIDC
  themselves, like the web CLI. apps.regno.ai is a SvelteKit app and can, as familychat does, with fewer moving parts.
- **Keep the Mothership gate:** the owner wants regno-oidc for every app.
