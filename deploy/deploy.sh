#!/usr/bin/env bash
# First-time setup of apps.regno.ai on this server's k3s, like familychat.regno.ai. Run ONCE as root:
#   sudo bash /home/regno-agent/work/regno-apps/deploy/deploy.sh
# It installs the Kubernetes setup where only root can change it, adds the regno-jobs job "apps-update" (so the agent can ship
# code updates with: touch /var/lib/regno-jobs/trigger/apps-update), and runs that job once. Safe to run again.
# It does NOT touch Caddy, DNS or the Mothership: see docs/deploy.md "Before the first deploy".
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root: sudo bash $0" >&2; exit 1; }
cd "$(dirname "$0")"
K="k3s kubectl"

if [ ! -s ../dist/apps-build.tgz ]; then
  echo "No build archive at dist/apps-build.tgz. As regno-agent, run: npm run package" >&2; exit 1
fi

echo "== Checking the Kubernetes setup (dry run)"
# A server-side dry run can't create objects in a namespace that doesn't exist yet, so create it first (harmless, idempotent).
$K create namespace regno-apps --dry-run=client -o yaml | $K apply -f - >/dev/null
$K apply -f k8s/app.yaml --dry-run=server >/dev/null

echo "== Installing root-owned copies"
install -o root -g root -m 755 -d /opt/regno-apps
install -o root -g root -m 644 k8s/app.yaml /opt/regno-apps/app.yaml
install -o root -g root -m 755 regno-job-apps-update /usr/local/sbin/regno-job-apps-update

echo "== Enabling the job"
systemctl enable --now regno-job@apps-update.path

echo "== Deploy"
/usr/local/sbin/regno-job-apps-update

echo
echo "== Done. Still needed if not yet done (docs/deploy.md, \"Sign in with Regno: set up once\"):"
echo "   1. The app registered at auth.regno.ai (regno-oidc-admin add-app apps) and the Secrets regno-apps-oidc and"
echo "      regno-apps-session. Without them every page answers 503."
echo "   2. Members: regno-oidc-admin add-member apps <email>. Only members get in."
echo "   3. kubectl apply does not delete objects removed from app.yaml: delete them by hand (docs/deploy.md, History)."
