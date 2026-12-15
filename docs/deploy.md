# Deploy and operate apps.regno.ai

Hosted like familychat.regno.ai: this server's k3s, behind Cloudflare, Caddy and Traefik. Namespace `regno-apps`. Sign-in is the
Mothership's (Regno SSO): see [ADR 0002](adr/0002-gate-at-traefik.md). **Nothing here has been deployed.**

## How it runs
- `deploy/k8s/app.yaml`: a Deployment on the stock `node:22-alpine` image. An init container unpacks the build archive from the
  ConfigMap `regno-apps-build`; the app runs `node build` as user 1000 with a read-only filesystem and no capabilities.
  Stateless: no volume, no Secret. A rolling update keeps the old pod until the new one is ready.
- A separate holding page ("Back in a moment") is shown by Traefik while the app restarts. It is built from
  `src/routes/holding` and loaded from the same archive into the ConfigMap `regno-apps-holding-page`.
- Traefik middlewares: `security-headers`, `holding-page`, `gate-headers` and `gate` (the Mothership check). The exchange path
  `/_regno/gate/exchange` has its own ingress without `gate`.
- No image registry (the agent has no Docker access), as for familychat.

## Before the first deploy
1. **The Mothership** must have the app mode of the web gate (regno-ai #333). It was deployed on 2026-12-14.
2. **Your account on the allow-list.** An app with no list lets nobody in. As an admin signed in to the Mothership:

       curl -s -X PUT -b "regno_session=$SESSION" -H 'content-type: application/json' \
         -d '{"emails":["you@example.com"]}' https://mothership.regno.ai/api/apps/apps/access

3. **DNS and Caddy:** a proxied Cloudflare record and a Caddy route for `apps.regno.ai`, the same as list.regno.ai's. (It is
   already in DNS: it currently answers 404 from the edge.) The check is in Traefik, so Caddy needs no `forward_auth`.

## Ship (needs the owner's approval)

    npm ci && npm test && npm run test:e2e
    npm run package                                  # builds and writes dist/apps-build.tgz (max 700 KiB)
    sudo bash /home/regno-agent/work/regno-apps/deploy/deploy.sh      # first time, and when the Kubernetes setup changes (root)
    touch /var/lib/regno-jobs/trigger/apps-update    # later code updates (no root)
    cat /var/lib/regno-jobs/status/apps-update.result /var/lib/regno-jobs/status/apps-update.log

The job (`/usr/local/sbin/regno-job-apps-update`, root-owned) reads only `dist/apps-build.tgz` (as the agent), checks its size
and paths, applies `/opt/regno-apps/app.yaml`, loads the holding page and the build, and restarts the app.

## Check it

    curl -sI https://apps.regno.ai/                  # 302 to https://mothership.regno.ai/api/auth/gate/grant?... (not signed in)
    curl -s -o /dev/null -w '%{http_code}' https://apps.regno.ai/_regno/gate/exchange   # 404 (no grant), never 503
    # In a browser: open https://apps.regno.ai/, sign in, see the cards and your email; open it in a private window: sign in again.
    # An account that is not on the list sees "This account does not have access to that app" on the login screen.

## What is not verified yet
The manifest has never been applied, and no cluster was reachable from the session that wrote it. Tested: the manifest's safety
properties (`tests/unit/manifest.test.ts`), the exchange forwarding (`tests/unit/gate.test.ts`), the page and headers
(`tests/e2e`). Assumed from Traefik's documentation and to be checked at the first deploy:
- `forwardAuth` returns the Mothership's redirect and its `Set-Cookie` (the state cookie) to the browser.
- A `forwardAuth` 401 for the app's own requests (assets, API) reaches the browser as 401.
- The exact-path ingress wins over `/`, so `/_regno/gate/exchange` is not sent through the check.
- `traefik.io/v1alpha1` middlewares are available (familychat uses them).
If the sign-in loops or the cookie does not stick, check those four first.

## Remove

    sudo k3s kubectl delete namespace regno-apps
    sudo systemctl disable --now regno-job@apps-update.path
