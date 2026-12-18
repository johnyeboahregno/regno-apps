# ADR 0006: regno-apps deploys from GitHub Actions through a runner on this server

- Status: Accepted (owner, 2026-12-18: "Add workflow to deploy regno-apps")
- Ticket: #24. Follows the pattern of the other Regno apps' deploys; see [docs/deploy.md](../deploy.md).

## Context
Deploys were run by hand: build here, then touch a trigger file that a root job applies. The owner wants a merge to master to
deploy, with the checks run first, as for regno-lists.

## Decision
1. **Checks on GitHub's runner** (unit tests, type check, build, browser tests) for every push and pull request.
2. **Deploys from a self-hosted runner on this server** (labels `self-hosted, linux, apps`), only on a push to master, never on
   a pull request. The runner runs as regno-agent and is a systemd service, enabled at boot.
3. **Kubernetes changes stay with `deploy.sh` (root).** The workflow updates code and the holding page through the root job
   `apps-update`. It does not touch the cluster's setup.
4. **The directory snapshot is made during the deploy, from a secret**, and fails the deploy if the secret is missing.

## Consequences
- Merging to master deploys to production. The owner's merge is the approval.
- The runner is registered to this repository only. Its token is used once, at registration, and the runner's own credentials
  are kept by the runner.
- Anyone who can push to master can run code on this server through the deploy. Branch protection on master is the control
  that matters, and it should be on.

## Alternatives considered
- **Deploy by hand, as before:** safe, but slow and easy to forget. The owner asked for the workflow.
- **SSH from GitHub's runner:** needs a key that can reach the server, and root access. Rejected: the job pattern needs no root.
