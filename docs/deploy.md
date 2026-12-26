# Deploy and operate apps.regno.ai

Hosted like familychat.regno.ai: this server's k3s, behind Cloudflare, Caddy and Traefik. Namespace `regno-apps`. Sign-in is
**Sign in with Regno at auth.regno.ai** (regno-oidc), done by the app itself: see [ADR 0004](adr/0004-sign-in-with-regno.md).
**First deployed on 2026-12-15** (`deploy.sh` as root; the `regno-job@apps-update.path` job is enabled).

## How it runs
- `deploy/k8s/app.yaml`: a Deployment on the stock `node:22-alpine` image. An init container unpacks the build archive from the
  ConfigMap `regno-apps-build`; the app runs `node build` as user 1000 with a read-only filesystem and no capabilities.
  Stateless: no volume. A rolling update keeps the old pod until the new one is ready.
- Secrets (created at deploy time, never in the repository, never printed): `regno-apps-oidc` (`issuer`, `client-id`,
  `client-secret`) and `regno-apps-session` (`session-secret`). Without them every page answers 503 "Sign-in is not set up yet".
- A separate holding page ("Back in a moment") is shown by Traefik while the app restarts. It is built from
  `src/routes/holding` and loaded from the same archive into the ConfigMap `regno-apps-holding-page`.
- Installable app ([ADR 0003](adr/0003-installable-app.md)): `/manifest.webmanifest` and the icons are static files, served
  before the sign-in check, so browsers and Google's icon fetcher can read them without signing in.
- One ingress, with the Traefik middlewares `security-headers` and `holding-page`. There is no Traefik sign-in check any more.
- No image registry (the agent has no Docker access), as for familychat.
- The server's disk is kept below kubelet's DiskPressure threshold by the hourly disk guard: see
  [disk-guard.md](disk-guard.md) (the 2026-12-26 "no available server" outage was a full disk).

## Sign in with Regno: set up once (root, on the server)
1. **Register the app at auth.regno.ai.** `regno-oidc-admin add-app` prints the client secret once; it goes straight into the
   Secret without being shown (the last line of the output is the secret):

       K="sudo k3s kubectl"
       OUT=$($K -n regno-oidc exec deploy/regno-oidc -- node admin.mjs add-app apps --name "Regno Apps" --mode invite \
         --redirect https://apps.regno.ai/login/regno/callback --logout https://apps.regno.ai/signed-out)
       $K -n regno-apps create secret generic regno-apps-oidc --from-literal=issuer=https://auth.regno.ai \
         --from-literal=client-id=apps --from-literal=client-secret="${OUT##*$'\n'}"
       unset OUT

2. **The session key:** a Secret `regno-apps-session` with a random `session-secret` of at least 32 characters.
3. **Who may open it:** `$K -n regno-oidc exec deploy/regno-oidc -- node admin.mjs add-member apps you@example.com`
   (`remove-member` to take someone off). Only members get in.
4. **DNS and Caddy:** already in place (2026-12-15).

## Deploy from GitHub Actions (#24)
`.github/workflows/deploy.yml` checks every push and pull request on GitHub's runner. A push to master then deploys from this
server's runner (service `actions.runner.johnyeboahregno-regno-apps.regno-apps-server`, labels `self-hosted, linux, apps`), as
regno-agent, the same way regno-lists is deployed. Merging to master therefore deploys. There is no `actions/checkout`, so the
job's steps run in the clone itself (`defaults.run.working-directory: /home/regno-agent/work/regno-apps`); a `cd` in one step
does not carry to the next. The steps:
1. `git fetch`, check out `master` and fast-forward the code in `~/work/regno-apps`. The clone is also used for feature work,
   and a feature branch cannot fast-forward to master once its PR is squash-merged (run 50489612269 failed that way), so the
   step switches to `master` itself. If the clone has uncommitted changes it stops instead and names the branch: commit or
   stash them and re-run. Untracked and git-ignored files (the `/anchor` snapshots) are left alone.
2. `npm ci`, then `node scripts/build-directory.mjs` with the `DIRECTORY_ORGS` secret (the App Directory snapshot is made here
   and never committed; the deploy stops if the secret is missing, so the directory cannot ship empty), then `npm run package`.
3. Touch `/var/lib/regno-jobs/trigger/apps-update`, wait for the root job's result, and check `https://apps.regno.ai/healthz`.

The workflow does not change the Kubernetes setup (`deploy/k8s/app.yaml`): that still needs `deploy.sh` as root.
To change the secret: `printf %s '<orgs>' | gh secret set DIRECTORY_ORGS -R johnyeboahregno/regno-apps`.
To manage the runner: `sudo ./svc.sh status` in `~/actions-runner-apps`. Its registration is per repository.

## /anchor progress tracker (ADR 0006)
- **Data.** The plan and progress snapshots are git-ignored and built on this machine:

      ANCHOR_PLAN_MD=<path to the work plan Markdown> node scripts/build-anchor-plan.ts     # writes src/lib/anchor/plan.json
      node scripts/anchor-progress.ts --set 4.5=done --note "What was done"            # updates src/lib/anchor/progress.json

  `npm run package` includes whatever snapshots are present. Without them, `/anchor` shows an example plan.
  After the work plan's phases or "Depends on" column change, rebuild the plan snapshot with `scripts/build-anchor-plan.ts`.
- **Gap plan snapshot.** The second tab reads `src/lib/anchor/gap-plan.json` (git-ignored, format in
  [anchor-tabs.md](anchor-tabs.md)). Edit or regenerate it in this clone, then check it with
  `npx vitest run tests/unit/anchor-tree.test.ts`; a bad snapshot fails that test and the build.
- **Publishing a snapshot-only change.** A snapshot change is not a commit, so nothing triggers a deploy. Re-run the latest
  successful `deploy` run on `master` (`gh run rerun <run id>`): it rebuilds this clone, snapshots included, at the same commit.
- **Keep this clone on `master`.** The deploy job runs `git merge --ff-only origin/master` here. If the clone is left on another
  branch, a squash-merged PR can't fast-forward and the deploy fails with "Not possible to fast-forward". Work on a branch here
  only briefly, and switch back to `master` once the branch is pushed.
- **Live pushes (optional, root, once).** Create the push token and re-run `deploy.sh` so the app reads it. The token is generated
  straight into the Secret, never printed:

      sudo k3s kubectl -n regno-apps create secret generic regno-apps-progress --from-literal=token="$(openssl rand -hex 32)"
      sudo bash /home/regno-agent/work/regno-apps/deploy/deploy.sh

  To push live, give the agent the same token: in `ANCHOR_PROGRESS_TOKEN`, or in the file `~/.config/regno/anchor-progress.token`
  (mode 600), which `scripts/anchor-progress.ts` reads when the variable is not set. Every push reaches open `/anchor` pages over
  SSE at once. Without a token the script only updates the local snapshot and says `NOT PUSHED`; a failed push stops with an
  error. Until the Secret exists, `POST /anchor/api/progress` answers 404 and progress shows up with each deploy.
  Live pushes are held in memory: a deploy or restart starts again from the snapshot in the build, which the script keeps in step.
- **Check it:**

      curl -s -o /dev/null -w '%{http_code}\n' -H 'Accept: application/json' https://apps.regno.ai/anchor      # 401
      curl -s -o /dev/null -w '%{http_code}\n' -X POST https://apps.regno.ai/anchor/api/progress                  # 404 (no token) or 401

## Ship (needs the owner's approval)

    npm ci && npm test && npm run test:e2e
    npm run package                                  # builds and writes dist/apps-build.tgz (max 700 KiB)
    sudo bash /home/regno-agent/work/regno-apps/deploy/deploy.sh      # first time, and when the Kubernetes setup changes (root)
    touch /var/lib/regno-jobs/trigger/apps-update    # later code updates (no root)
    cat /var/lib/regno-jobs/status/apps-update.result /var/lib/regno-jobs/status/apps-update.log

The job (`/usr/local/sbin/regno-job-apps-update`, root-owned) reads only `dist/apps-build.tgz` (as the agent), checks its size
and paths, applies `/opt/regno-apps/app.yaml`, loads the holding page and the build, and restarts the app.

## Check it

    curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' -H 'Accept: text/html' https://apps.regno.ai/
                                                     # 303 to /login/regno (then auth.regno.ai)
    curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://apps.regno.ai/login/regno
                                                     # 303 to https://auth.regno.ai/auth?client_id=apps&...&code_challenge_method=S256
    curl -s -o /dev/null -w '%{http_code}\n' -H 'Accept: application/json' https://apps.regno.ai/      # 401
    curl -s -o /dev/null -w '%{http_code}\n' https://apps.regno.ai/manifest.webmanifest               # 200 (public)
    # In a browser: open https://apps.regno.ai/, sign in at auth.regno.ai, see the cards and your email.
    # Sign out: confirm "Sign out of Regno?" at auth.regno.ai, land on "Signed out"; reopening apps.regno.ai asks you to sign in.
    # An account that is not a member lands on "No access", with "Use a different account".

## History
- 2026-12-15, first deploy: signed in through the Mothership web gate (ADR 0002). Verified then: Traefik `forwardAuth` passed
  redirects, cookies and 401s through as expected. Replaced the same day by Sign in with Regno (ADR 0004, #17); the old gate
  middlewares and the exchange and install ingresses were deleted from the cluster.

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
