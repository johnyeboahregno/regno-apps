# Apps launcher (apps.regno.ai)

Single-page app that lists every Regno app with its icon, link and summary, behind the Regno sign-in (SSO).
Architecture: [ADR 0001](../adr/0001-mothership-sso.md).

## Phase 1: Static launcher (#1, `feature/1-apps-launcher`, not deployed)
- Card grid driven by `apps.json` (name, icon, url, summary), search, dark/light toggle.

## Phase 2: Gate apps through the Mothership (regno-ai #333)
- Add app mode to `packages/auth/src/gate.ts` and `apps/mothership/src/lib/server/web-gate.ts` (`X-Regno-App`).
- Add per-app allow-lists of Mothership accounts (an app with no list lets nobody in), with an admin screen to edit them.
- Write failing tests first, alongside the existing `web-gate.test.ts`. The Architect path must stay unchanged.

## Phase 3: Launcher on SvelteKit and k3s (#2)
- Rebuild the launcher in SvelteKit (the Regno standard for web UIs) with the approved design tokens and logos.
- Show the signed-in user from `X-Regno-User`, with a sign-out link to the Mothership.
- Add a k3s manifest (namespace, deployment, service, Traefik ingress for apps.regno.ai) and a holding page, like
  regno-chats and regno-lists.
- Add a Caddy block for apps.regno.ai: `forward_auth` to the Mothership and `/_regno/gate/exchange` passed through.
- Replace the placeholder entries in `apps.json` with the real apps: list.regno.ai, familychat.regno.ai,
  code.regno.ai, and others.

## Phase 4: Move the existing apps to SSO (separate issues and PRs in each repo)
- familychat.regno.ai (regno-platform/regno-chats#10): replace its own login with the gate, then retire the Secret `regno-chats-auth`.
- list.regno.ai (regno-lists#3): guests get Mothership accounts on the list's allow-list, then the secret link is retired.

## Rules
- No AI features are included, so shadow mode does not apply. If any are added later, they ship in shadow mode first.
- Nothing is deployed to production without the owner's explicit approval.
- Issues: regno-apps #1 and #2, regno-ai #333, regno-platform/regno-chats #10, regno-lists #3.
