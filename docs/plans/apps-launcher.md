# Apps launcher (apps.regno.ai)

Single-page app that lists every Regno app with its icon, link and summary, behind the Regno sign-in (SSO).
Architecture: [ADR 0001](../adr/0001-mothership-sso.md).

## Phase 1: Launcher page (#1, `feature/1-apps-launcher`, not deployed)
- A SvelteKit page (prerendered) listing `src/lib/apps.json` (name, icon, url, summary) as cards, with search and
  a dark/light toggle. It uses the approved Midnight and Daylight tokens and the Regno logos.
- `apps.json` is validated (https links only, no duplicates), with unit tests (vitest) and browser tests on desktop
  and phone (Playwright).
- The list has only the apps whose addresses are confirmed: list.regno.ai, familychat.regno.ai and code.regno.ai.

## Phase 2: Gate apps through the Mothership (regno-ai #333, PR #336: merged and deployed 2026-12-14)
- Add app mode to `packages/auth/src/gate.ts` and `apps/mothership/src/lib/server/web-gate.ts` (`X-Regno-App`).
- Add per-app allow-lists of Mothership accounts (an app with no list lets nobody in), with an admin screen to edit them.
- Write failing tests first, alongside the existing `web-gate.test.ts`. The Architect path must stay unchanged.

## Phase 3: Launcher on k3s with SSO (#2, `feature/2-apps-k3s-sso`, not deployed)
- Done in the PR: the signed-in email from `X-Regno-User`; the sign-in exchange forwarded to the Mothership
  (`src/lib/gate.ts`); `/healthz`; security headers; a holding page built from SvelteKit; the Kubernetes setup with the Traefik
  gate (`deploy/k8s/app.yaml`); the root deploy script and the no-root update job; the build archive (`npm run package`);
  [ADR 0002](../adr/0002-gate-at-traefik.md); [docs/deploy.md](../deploy.md).
- To do before it is live (needs the owner's approval): put the owner's account on the allow-list for `apps`; a Caddy route
  and proxied DNS record for apps.regno.ai like list.regno.ai's; run `deploy/deploy.sh` once as root; then check the four
  things listed under "What is not verified yet" in docs/deploy.md.
- Add the remaining apps to `apps.json` once their addresses are known (for example Life Line, Agents Office and Jobs).

## Phase 4: Move the existing apps to SSO (separate issues and PRs in each repo)
- familychat.regno.ai (regno-platform/regno-chats#10): replace its own login with the gate, then retire the Secret `regno-chats-auth`.
- list.regno.ai (regno-lists#3): guests get Mothership accounts on the list's allow-list, then the secret link is retired.

## Rules
- No AI features are included, so shadow mode does not apply. If any are added later, they ship in shadow mode first.
- Nothing is deployed to production without the owner's explicit approval.
- Issues: regno-apps #1 and #2, regno-ai #333, regno-platform/regno-chats #10, regno-lists #3.
