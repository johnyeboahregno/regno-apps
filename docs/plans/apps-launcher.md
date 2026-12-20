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

## Phase 3c: Every running app, and a tidier layout (`feat/tidy-layout-all-apps`)
- `apps.json` lists every Regno app on this server that has a page to open, found from the k3s ingresses on 2026-12-15:
  Agents (john.regno.ai/agents, added 2026-12-19), Architect (john.regno.ai), Christmas List, Dev (dev.regno.ai), Family Chat, Mothership, Project Lex (lex.regno.ai),
  RegnoIQ (iq.regno.ai), Web CLI and Anchor (apps.regno.ai/anchor, the Anchor build page, added 2026-12-19). Left out on purpose: mcp.regno.ai, simagent.regno.ai and tenders.regno.ai (services that
  answer 404 at `/`, no page to open) and darren.regno.ai (another person's Architect). `tests/unit/apps.test.ts` pins the list.
- Layout: the header is one row on desktop (logo, title, search, Dashboard, theme) and two rows on phones (search on the
  second); each card is a compact row with the icon in a tile beside the name, a two-line summary and the host; the signed-in
  email is in a footer. `tests/e2e/launcher.spec.ts` checks the header rows, icon placement and no sideways scroll on desktop
  and phone.

## Phase 3d: The Courtly VPS apps (`feat/courtly-server-apps`)
- The Courtly VPS (Docker Compose behind Courtly's Caddy; no SSH access from the agent) was surveyed on 2026-12-15 from the
  repositories that deploy to it (`VPS_HOST` in their workflows), Courtly's `docker/caddy/Caddyfile`, and a request to each
  host. Added: ASH (ash.regno.ai), Courtly (play.courtly.win; live.courtly.org.uk is the same app), KOVA (kova.regno.ai),
  Life Line (lifeline.regno.ai), OFIE (ofie.regno.ai), Okyema (john.okyema.work) and SIKA, the StudyFund app (uni.sika.digital).
- Not added because they did not answer: play.courtly.org, vault.kova.regno.ai and studyfund.app.

## Phase 3b: Dashboard (`feature/dashboard`, not deployed)
- `/dashboard`, behind the same Traefik sign-in as the launcher. Four parts:
  - **You**: the signed-in email (`X-Regno-User`). The page says each app decides for itself who may open it: the launcher
    cannot read the Mothership's per-app allow-lists, so it does not claim to show them.
  - **App health**: the server probes every app in `apps.json` (`src/lib/status.ts`: HEAD, redirects not followed, under 500 is
    up, 4 s timeout) and streams the result over Server-Sent Events at `/dashboard/events` every 20 s. One shared 15 s cache,
    so any number of open dashboards cause one probe per app per 15 s.
  - **Recently opened**: kept in the browser's `localStorage` (`src/lib/recent.ts`), recorded when a card is opened from the
    launcher or the dashboard. Nothing is stored on the server.
  - **This build**: version, short commit and build time, set at build time (`define` in `vite.config.ts`).
- Not done: other apps' versions and deploy times. They need each app to report them (for example a `/version` endpoint);
  until then the page says so.

## Sign in with Regno (#17, 2026-12-15)
- The owner moved every Regno app to regno-oidc at auth.regno.ai (regno-ai `docs/architecture/regno-oidc.md`, #349).
  apps.regno.ai now signs in there itself, as familychat does, and the Mothership gate of phases 2 and 3 is removed from it
  ([ADR 0004](../adr/0004-sign-in-with-regno.md)). The Mothership gate's app mode stays in regno-ai until #349 retires it.

## Phase 4: Move the existing apps to SSO (separate issues and PRs in each repo)
- familychat.regno.ai (regno-platform/regno-chats#10): replace its own login with the gate, then retire the Secret `regno-chats-auth`.
- list.regno.ai (regno-lists#3): guests get Mothership accounts on the list's allow-list, then the secret link is retired.

## Rules
- No AI features are included, so shadow mode does not apply. If any are added later, they ship in shadow mode first.
- Nothing is deployed to production without the owner's explicit approval.
- Issues: regno-apps #1 and #2, regno-ai #333, regno-platform/regno-chats #10, regno-lists #3.
