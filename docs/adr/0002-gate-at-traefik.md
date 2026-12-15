# ADR 0002: apps.regno.ai is gated at Traefik, and the app forwards the sign-in exchange

- Status: Superseded by [ADR 0004](0004-sign-in-with-regno.md) (2026-12-15). Was deployed 2026-12-15.
- Ticket: #2. Builds on [ADR 0001](0001-mothership-sso.md) and regno-ai's
  [web gate for Regno apps](https://github.com/johnyeboahregno/regno-ai/blob/master/docs/architecture/web-gate-apps.md).

## Context
code.regno.ai is gated by a Caddy `forward_auth` block that asks the Mothership about every request. The shared Caddyfile is
root-only on this server, so it cannot be read or changed from an agent session, and its k3s routes ("the same as
list.regno.ai's") are not described anywhere I can see. The request path for k3s apps is Cloudflare, Caddy, Traefik, the app,
so Traefik is the last hop before the app, and k3s already needs Traefik configuration for the ingress and holding page.

## Decision
1. **The check runs in Traefik, not Caddy.** A `forwardAuth` middleware (`gate`) asks `https://mothership.regno.ai/api/auth/gate`
   about every request. Whatever Caddy does in front, nothing reaches the app without passing it. Caddy only needs a plain
   route for the host, like the other k3s apps.
2. **Traefik names the app, not the visitor.** A headers middleware (`gate-headers`) sets `X-Regno-App: apps` and
   `X-Regno-Web-Host: apps.regno.ai`, overwriting anything a visitor sent, and clears any `X-Regno-User` a visitor sent. The
   gate's `authResponseHeaders` then adds the real `X-Regno-User`.
3. **The sign-in exchange goes to the app, which forwards it.** `/_regno/gate/exchange` cannot be behind the check (it is how a
   visitor gets past it), and Traefik cannot easily rewrite it to another host (that needs `ExternalName` services, which
   Traefik does not allow by default). So a separate, exact-path ingress sends it to the launcher, and
   `src/routes/_regno/gate/exchange` forwards it to the Mothership (`src/lib/gate.ts`): it names the app and host from its own
   settings, passes on only the `regno_gate_state` cookie, does not follow redirects, passes on the Mothership's redirect and
   cookies, and refuses a redirect that leaves this site and the Mothership. Unconfigured, it answers 503.
4. **The launcher renders per request.** It shows the signed-in email from `X-Regno-User`, so it is no longer prerendered.
   The email is for display only: nothing in the app decides anything from it, so a pod-to-pod request that fakes the header
   can change only what its own response shows.
5. **The holding page is built from SvelteKit** (`src/routes/holding`, prerendered, no JavaScript, reloads itself) and loaded
   by the update job from the same archive, so there is no hand-written HTML.
6. **Security headers are set in two places**: the app's hook and a Traefik middleware, because prerendered files are served
   without hooks.

## Consequences
- apps.regno.ai needs no Secret, volume or password. Access is the Mothership's allow-list for the app `apps`.
- The manifest was written without access to the cluster. Its safety properties are tested (`tests/unit/manifest.test.ts`) and
  the exchange logic is tested (`tests/unit/gate.test.ts`), but how Traefik behaves with the real Mothership is **not** verified
  until the first deploy: see [docs/deploy.md](../deploy.md#what-is-not-verified-yet).
- Moving familychat and list.regno.ai onto the gate can copy the three middlewares and the exchange route.

## Alternatives considered
- **Caddy `forward_auth` like code.regno.ai:** the closest match, but the Caddyfile is root-only here, so I could neither read
  it nor test a block against it. It remains a valid way to do the same check.
- **Rewrite the exchange in Traefik (`replacePath` and an `ExternalName` service to the Mothership):** keeps the app out of
  the sign-in, but needs a Traefik setting (`allowExternalNameServices`) that may be off, and cannot be unit-tested.
- **Check the Mothership cookie in the app itself:** the Mothership session cookie must never leave the Mothership.
