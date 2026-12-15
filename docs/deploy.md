# Deploy and operate apps.regno.ai

Hosted like familychat.regno.ai: this server's k3s, behind Cloudflare, Caddy and Traefik. Namespace `regno-apps`. Sign-in is the
Mothership's (Regno SSO): see [ADR 0002](adr/0002-gate-at-traefik.md). **First deployed on 2026-12-15** (`deploy.sh` as root; the
`regno-job@apps-update.path` job is enabled).

## How it runs
- `deploy/k8s/app.yaml`: a Deployment on the stock `node:22-alpine` image. An init container unpacks the build archive from the
  ConfigMap `regno-apps-build`; the app runs `node build` as user 1000 with a read-only filesystem and no capabilities.
  Stateless: no volume, no Secret. A rolling update keeps the old pod until the new one is ready.
- A separate holding page ("Back in a moment") is shown by Traefik while the app restarts. It is built from
  `src/routes/holding` and loaded from the same archive into the ConfigMap `regno-apps-holding-page`.
- Installable app ([ADR 0003](adr/0003-installable-app.md)): the ingress `regno-apps-install` serves `/manifest.webmanifest`
  and the four icons under `/icons/` (exact paths) without the gate. A change to it needs `deploy.sh` (root), like any change
  to `app.yaml`.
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

    curl -sI https://apps.regno.ai/                  # 401: requests that are not a page navigation (assets, API) are refused
    curl -s -o /dev/null -D - -H 'Accept: text/html' -H 'Sec-Fetch-Mode: navigate' https://apps.regno.ai/
                                                     # 302 to https://mothership.regno.ai/api/auth/gate/grant?... + regno_gate_state cookie
    curl -s -o /dev/null -D - https://apps.regno.ai/_regno/gate/exchange
                                                     # 302 to https://mothership.regno.ai/login?error=app-expired (no grant), never 503
    # In a browser: open https://apps.regno.ai/, sign in, see the cards and your email; open it in a private window: sign in again.
    # Sign out (needs regno-ai #378 deployed): click it; you land on the Regno login screen. Reopen https://apps.regno.ai/ - it must ask
    # you to sign in again, not let you straight back in. (Other gated apps keep their own cookie until it expires.)
    # An account that is not on the list sees "This account does not have access to that app" on the login screen.

## What was verified at the first deploy (2026-12-15)
- The rollout succeeded; the holding page and the app pods are Running, and the app logs `Listening on http://0.0.0.0:3140`.
- `forwardAuth` returns the Mothership's redirect and its `Set-Cookie` (`regno_gate_state`) to the browser.
- A `forwardAuth` 401 for requests that are not a page navigation reaches the client as 401.
- The exact-path ingress wins over `/`: `/_regno/gate/exchange` is not gated and passes the missing grant to the Mothership.
- `traefik.io/v1alpha1` middlewares are available; Caddy and Cloudflare already route `apps.regno.ai`.

Not yet verified: a full sign-in in a browser. That needs your account on the allow-list (step 2 above). If the sign-in loops or
the cookie does not stick, start there.

**The build ConfigMap is loaded with a server-side apply.** A client-side `kubectl apply` stores the whole object in the
`last-applied-configuration` annotation, and the base64 archive is far over that annotation's 256 KiB limit (the first attempt failed
with `metadata.annotations: Too long`). `tests/unit/job.test.ts` keeps it that way.

## Install on a phone
- Android (Chrome): open https://apps.regno.ai/, sign in, then menu ⋮ → **Add to home screen** → **Install**.
- iPhone (Safari): open it, sign in, then Share → **Add to Home Screen**. The home-screen app asks you to sign in once.
- Check the public files: `curl -s -o /dev/null -w '%{http_code}' https://apps.regno.ai/manifest.webmanifest` is 200 (not 302).

## Remove

    sudo k3s kubectl delete namespace regno-apps
    sudo systemctl disable --now regno-job@apps-update.path
