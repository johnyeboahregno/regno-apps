# regno-apps

apps.regno.ai: one page listing every Regno app with its icon, link and summary. SvelteKit (adapter-node), Svelte 5,
styled with the Regno UI themes Midnight (dark, default) and Daylight (light) from `regno-ai/design/themes/ui`.

- The app list: [`src/lib/apps.json`](src/lib/apps.json). Each entry has `name`, `icon` (an emoji, an https image URL
  or a path under `static/`), `url` (https only) and `summary`. The list is checked by `parseApps` in
  [`src/lib/apps.ts`](src/lib/apps.ts) at build time, so a bad entry fails the tests and the build.
- The page: [`src/routes/+page.svelte`](src/routes/+page.svelte). It is prerendered, with search and a theme toggle
  that is remembered in `localStorage` and applied before first paint.
- Content-Security-Policy: set in `vite.config.ts`. The one inline script in `src/app.html` is allowed by its hash.

## Develop

    npm install
    npm run dev            # http://localhost:5173
    npm test               # unit tests (vitest)
    npm run check          # types and Svelte diagnostics
    npm run build && npm run test:e2e   # browser tests on desktop and phone (Playwright)

If the browser's system libraries are missing and you can't install packages:
`eval "$(bash scripts/e2e-browser-libs.sh)"` before `npm run test:e2e`.

## Sign-in and deployment

Not set up yet. Sign-in will use the Mothership (Regno SSO), as described in
[ADR 0001](docs/adr/0001-mothership-sso.md). Hosting on k3s is phase 3 of the
[plan](docs/plans/apps-launcher.md).
