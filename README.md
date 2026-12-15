# regno-apps

apps.regno.ai: one page listing every Regno app with its icon, link and summary. SvelteKit (adapter-node), Svelte 5,
styled with the Regno UI themes Midnight (dark, default) and Daylight (light) from `regno-ai/design/themes/ui`.

- The app list: [`src/lib/apps.json`](src/lib/apps.json). Each entry has `name`, `icon` (an emoji, an https image URL
  or a path under `static/`), `url` (https only) and `summary`. The list is checked by `parseApps` in
  [`src/lib/apps.ts`](src/lib/apps.ts) at build time, so a bad entry fails the tests and the build.
- App icons: each app's own icon (its touch icon or web-app manifest icon, or its repo's, resized to a 96x96 PNG) is in
  [`static/icons/apps/`](static/icons/apps) and set as `"icon": "/icons/apps/<name>.png"`. They are copies, not links, because most
  apps are behind sign-in. An app with no icon of its own (Christmas List, Dev, Web CLI) keeps its emoji. A test fails if an icon
  path points at a missing file or a file is unused. To add one, resize it (96x96 PNG, under 20 KB) and add the entry.
- The page: [`src/routes/+page.svelte`](src/routes/+page.svelte), rendered per request (the signed-in email is in the footer), with
  search, a Dashboard link and a theme toggle that is remembered in `localStorage` and applied before first paint.
- The dashboard: [`src/routes/dashboard`](src/routes/dashboard), at `/dashboard`. Shows who is signed in, live app health
  (probed server-side, pushed over Server-Sent Events from `/dashboard/events`), recently opened apps (this browser only) and
  this build's version. Details: [docs/plans/apps-launcher.md](docs/plans/apps-launcher.md), "Phase 3b".
- Header: the Regno mark only (`static/logo-mark.png`, the approved purple mark). **Sign out** (shown when signed in) clears this host's
  `regno_gate` cookie (`POST /logout`, same-origin only) and then goes to the Mothership's sign-out, which ends the Mothership session and
  returns here (regno-ai `GET /api/auth/gate/logout`). Both halves are needed: each side can clear only its own cookie.
- Installable on phones: `static/manifest.webmanifest` and `static/icons` (redraw with `node scripts/make-icons.mjs`);
  served outside the sign-in gate, see [ADR 0003](docs/adr/0003-installable-app.md).
- Content-Security-Policy: set in `vite.config.ts`. The one inline script in `src/app.html` is allowed by its hash.

## Develop

    npm install
    npm run dev            # http://localhost:5173
    npm test               # unit tests (vitest)
    npm run check          # types and Svelte diagnostics
    npm run build && npm run test:e2e   # browser tests on desktop and phone (Playwright)
    npm run package        # dist/apps-build.tgz for the k3s update job (docs/deploy.md)

If the browser's system libraries are missing and you can't install packages:
`eval "$(bash scripts/e2e-browser-libs.sh)"` before `npm run test:e2e`.

## Sign-in and deployment

Sign-in is the Mothership's (Regno SSO), not the app's: Traefik asks the Mothership about every request, and only accounts on
the Mothership's allow-list for the app `apps` get in. The app shows the signed-in email (`X-Regno-User`) and forwards the
sign-in exchange (`src/lib/gate.ts`). Decisions: [ADR 0001](docs/adr/0001-mothership-sso.md) and
[ADR 0002](docs/adr/0002-gate-at-traefik.md). Hosting on k3s, the Kubernetes setup and what is not verified yet:
[docs/deploy.md](docs/deploy.md). The plan: [docs/plans/apps-launcher.md](docs/plans/apps-launcher.md).
