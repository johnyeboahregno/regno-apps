# ADR 0003: apps.regno.ai is installable, with its manifest and icons outside the sign-in gate

- Status: Accepted (owner asked for the app to be installable on mobile, 2026-12-15)
- Builds on [ADR 0002](0002-gate-at-traefik.md), which gated the whole site except the sign-in exchange.

## Context
A browser offers to install a site when it links a web app manifest with a name, `start_url`, `display: standalone` and
192 px and 512 px icons (Chrome no longer needs a service worker). Browsers fetch the manifest without cookies unless told
otherwise, and on Android Chrome sends the manifest and icons to Google's servers to build the installed app (a WebAPK). Those
servers have no sign-in, so behind the gate they would get a redirect or 401 and the app would not install properly.

## Decision
1. `static/manifest.webmanifest` and four PNG icons in `static/icons` (192, 512, maskable 512, Apple 180), drawn from the
   Regno brand mark (the owner's white logo, recoloured Regno blue `--signal-blue`) on the Midnight background by `scripts/make-icons.mjs`. `src/app.html` links them, sets `theme-color` and
   the Apple home-screen tags; the Content-Security-Policy gains `manifest-src 'self'`.
2. A third ingress, `regno-apps-install`, serves **exactly** those five paths without the `gate` middleware (still with the
   security headers and the holding page). Exact paths, not a prefix, so nothing else is reachable without signing in.
3. **No service worker.** It is not needed to install, and caching pages behind a sign-in risks showing a stale or
   signed-out view. Offline use is not a goal.

## Consequences
- Anyone can fetch the manifest (the name "Regno Apps" and two colours) and the icons. Nothing else is public.
- The installed app opens at `/` and goes through the gate like the website. On Android it shares Chrome's cookies, so it is
  usually already signed in. On iPhone a home-screen app keeps its own cookies, so the first launch asks to sign in again.
- `tests/unit/manifest.test.ts` pins the ungated paths; `tests/unit/pwa.test.ts` checks the manifest, icon sizes and the
  ingress; `tests/e2e/launcher.spec.ts` asks Chrome for installability errors on desktop and phone.
