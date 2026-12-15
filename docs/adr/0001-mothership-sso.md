# ADR 0001: Regno apps sign in through the Mothership (SSO)

- Status: Superseded for apps.regno.ai by [ADR 0004](0004-sign-in-with-regno.md) (2026-12-15): Regno apps sign in at auth.regno.ai. Was accepted by the owner on 2026-12-14.
- Date: 2026-12-14
- Plan: [docs/plans/apps-launcher.md](../plans/apps-launcher.md)

## Context
The owner wants one Regno sign-in for every app, the same as code.regno.ai, with accounts stored where
code.regno.ai's and the Mothership's are stored. Today:

| App | Sign-in | Credentials |
|---|---|---|
| code.regno.ai (web CLI) | Mothership web gate (`REGNO_WEB_AUTH=mothership`) | Mothership user database |
| Mothership | Mothership login (`regno_session`) | Mothership user database |
| familychat.regno.ai (regno-chats) | Its own login: username, scrypt hash, reCAPTCHA, `__Host-fc_session` cookie | k8s Secret `regno-chats-auth` |
| list.regno.ai (regno-lists) | None: a secret link token | k8s Secret `christmas-list-token` |

How the web gate works (regno-ai: `packages/auth/src/gate.ts`, `apps/mothership/src/lib/server/web-gate.ts`,
`docs/operations/web-cli.md`):
1. Caddy uses `forward_auth` to send every request to the Mothership's `/api/auth/gate`.
2. A visitor without a session goes to the Mothership login. The Mothership then returns a one-use, 60-second
   grant to `https://<host>/_regno/gate/exchange`.
3. The host gets its own `regno_gate` cookie (host-only, 8 hours). The cookie is checked on every request for
   signature, host, revocation and authorisation.

Once someone is signed in to the Mothership, every other gated host signs them in with a redirect and no
password, which gives SSO. The Mothership session cookie never leaves the Mothership.

**The gap:** the gate only knows Architects. It requires `X-Regno-Architect` and only lets in that Architect's
owner. An app such as apps.regno.ai has no Architect.

## Decision
1. **The Mothership is the identity provider for all Regno apps.** It uses the same accounts, login screen and
   revocation as code.regno.ai. Apps store no passwords of their own.
2. **Generalise the web gate to apps (regno-ai change).** Add an app mode next to the Architect mode:
   - Caddy sends `X-Regno-App: <slug>` instead of `X-Regno-Architect`.
   - Tokens carry `app` instead of `arch`, and the audience stays `gate:<host>`.
   - Authorisation uses a **per-app allow-list of Mothership accounts kept in the Mothership**. An app with
     no list lets nobody in.
   - The Architect path is unchanged and keeps its tests.
3. **Gate apps at Caddy, like code.regno.ai.** Each app gets a Caddy block with `forward_auth` to the Mothership
   and passes `/_regno/gate/exchange` through to it. The app trusts `X-Regno-User` from Caddy, and only Caddy can
   reach it (Traefik ingress, no public port).
4. **apps.regno.ai is the first app on the gate.** After that, familychat.regno.ai and list.regno.ai move to the
   gate in their own issues and PRs, and `regno-chats-auth` is then retired.

## Owner decisions (2026-12-14)
1. Access: a per-app allow-list of Mothership accounts.
2. list.regno.ai guests get Mothership accounts, and the secret link is retired when the list moves to SSO.

## Still open
- Where is the shared Caddyfile that fronts the k3s apps, and should the app blocks be written by a deploy script
  (like the web CLI's `# BEGIN REGNO WEB CLI` block) or by hand?

## Consequences
- One account and one sign-in across apps. Changing a password or signing out everywhere in the Mothership locks
  out every app within one request.
- If the Mothership is down, gated apps cannot sign anyone in. Existing app cookies are still checked against the
  Mothership on every request, so the apps are unavailable too. This is the same trade-off code.regno.ai already has.
- regno-ai gets a security-sensitive change (the gate). It needs its own ADR, tests and review there.

## Alternatives considered
- **Shared cookie on `.regno.ai`:** simpler, but every subdomain (including untrusted ones) would receive the
  session cookie. The existing gate deliberately keeps cookies host-only.
- **Copy the regno-chats login into each app:** a separate password per app and no SSO. Rejected.
- **An external IdP (Google, Authentik, Keycloak):** a second identity store alongside the Mothership's. Rejected
  because the owner wants credentials in the same place as code.regno.ai.
