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
- Header: the Regno mark only (`static/logo-mark.png`, the approved purple mark). **Sign out** (shown when signed in) clears the app's
  session (`POST /logout`, same-origin only), then signs out of Regno at auth.regno.ai, which returns to `/signed-out`.
- Installable on phones: `static/manifest.webmanifest` and `static/icons` (redraw with `node scripts/make-icons.mjs`);
  public static files (served before the sign-in check), see [ADR 0003](docs/adr/0003-installable-app.md).
- Content-Security-Policy: set in `vite.config.ts`. The one inline script in `src/app.html` is allowed by its hash.

- Anchor build: [`src/routes/anchor`](src/routes/anchor), at `/anchor`. The Anchor platform's build shown as levels of the solution
  (each phase on a level set by its dependencies, with lines between them) that fill in, live over Server-Sent Events (`/anchor/events`). Progress is pushed with a bearer token to `/anchor/api/progress`. The
  plan and progress are private snapshots, never committed ([ADR 0006](docs/adr/0006-anchor-progress-tracker.md)).
  The page has two tabs: **Anchor app work** (the build above) and **Atlas 10 gap plan**, a tree grid of a gap analysis and its
  implementation plan, also from a private snapshot ([docs/anchor-tabs.md](docs/anchor-tabs.md)).

## Develop

    npm install
    npm run dev            # http://localhost:5173
    npm run dev:preview    # behind preview.regno.ai: started by /preview or the eye in code.regno.ai (see below)
    npm test               # unit tests (vitest)
    npm run check          # types and Svelte diagnostics
    npm run build && npm run test:e2e   # browser tests on desktop and phone (Playwright)
    npm run package        # dist/apps-build.tgz for the k3s update job (docs/deploy.md)

If the browser's system libraries are missing and you can't install packages:
`eval "$(bash scripts/e2e-browser-libs.sh)"` before `npm run test:e2e`.

**Preview (#26).** `/preview` or the eye in code.regno.ai runs `npm run dev:preview` and opens the app at preview.regno.ai,
already signed in: that host is behind the code.regno.ai sign-in, and the dev-only `scripts/preview-sign-in.ts` turns the key
Caddy adds after it into an app session (shown as `owner@preview.invalid`). It uses its own random session secret and placeholder
sign-in settings; nothing of it is in `src/` or the production build.

## Sign-in and deployment

Sign in with Regno: the app is an invite-only OpenID Connect client (`apps`) of auth.regno.ai (regno-oidc), using familychat's
client (`src/lib/server/oidc.ts`). After a checked sign-in it keeps its own 8-hour session cookie (`src/lib/server/auth.ts`); the
check is in `src/hooks.server.ts`. Who may open it is decided at auth.regno.ai (`regno-oidc-admin add-member apps <email>`).
Decision: [ADR 0004](docs/adr/0004-sign-in-with-regno.md) (it replaces the Mothership gate of ADR 0001 and 0002). Hosting on k3s,
the Secrets and how to register the app: [docs/deploy.md](docs/deploy.md). The browser tests run the real sign-in against a fake
issuer (`tests/e2e/fake-issuer.mjs`). The plan: [docs/plans/apps-launcher.md](docs/plans/apps-launcher.md).

## App Directory (`/directory`)

A side-menu tree of every repository I have committed to, in the organisations listed in `DIRECTORY_ORGS`: org, then repository,
then its kind (app, website or other). Signed-in members only. The kind is a guess from the repository name (`src/lib/directory.ts`, `kindOf`).

- The data is a snapshot, `src/lib/directory.json`, written by `DIRECTORY_ORGS=<org,org,...> node scripts/build-directory.mjs`
  (needs the GitHub CLI, signed in as the author). **It is never committed** (`.gitignore`): this repository is public and the
  snapshot names private repositories of other organisations. Without a snapshot the page says so and the tests that need one
  are skipped. It counts commits by johnyeboahregno on each repository's default branch; empty repositories count as zero.
  Run it again to refresh the list.
- It is read on the server only (`src/routes/directory/+page.server.ts`), so private repository names reach a browser only
  inside a signed-in member's page.
- To change a kind, edit its `kind` in `directory.json`. The page and tests accept only `app`, `website` or `other`.
- Not yet: reading each repository to find the apps inside it, a live refresh, and a link to a repository's deployment.
