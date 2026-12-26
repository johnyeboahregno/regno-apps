# Disk guard (server-wide)

`deploy/host/disk-guard/` keeps this server's root disk clear of build caches, so k3s never reaches DiskPressure.
Installed on 2026-12-26 with `sudo deploy/host/disk-guard/install.sh` (safe to run again after a change).

## Why: the 2026-12-26 outage
- apps.regno.ai answered `503 no available server` from 00:51 to 11:55 UTC on 2026-12-26.
- Cause: the Angular CLI build cache `~/work/regno-cloud/angular/libraries/.angular/cache` grew to **117G** in six days (it
  never evicts old entries). `/` reached 91% used, under kubelet's 10%-free threshold, so the node was tainted
  `node.kubernetes.io/disk-pressure:NoSchedule` and pods across every namespace were evicted and could not be rescheduled.
- Kubelet's emergency image cleanup also deleted the locally imported images of `regno-pipeline` and `project-lex`, which
  run with `imagePullPolicy: Never` and so stayed down after the disk was freed. `regno-pipeline` was restored with
  `docker save regno-pipeline:<tag> | sudo k3s ctr images import -`; `project-lex` needs its deploy workflow re-run.
- Fix: deleted the Angular cache, the Docker build cache (5.5G) and old journal files (3.1G); `/` went to 62%.

## What runs
- `regno-disk-guard.timer` runs `/usr/local/sbin/regno-disk-guard` hourly (and 10 minutes after boot), as root:
  1. removes any `.angular/cache` under `/home` larger than 5 GiB or untouched for 14 days (only directories named
     exactly `.angular/cache`; the next build recreates the cache);
  2. `docker builder prune --keep-storage 10GB`;
  3. if `/` is still at 80% or more: `docker image prune -f` (dangling images only) and `journalctl --vacuum-size=500M`,
     and logs a `WARNING`.
- It **never** prunes k3s images (see above) and never touches Docker volumes, which may hold data.
- `/etc/systemd/journald.conf.d/regno-size.conf` caps the journal at 1G.

## Operate
- Last runs: `journalctl -u regno-disk-guard.service -n 50` (look for `remove` and `WARNING` lines).
- Preview without removing: `sudo DRY_RUN=1 /usr/local/sbin/regno-disk-guard`.
- Settings (environment, e.g. in a `systemctl edit regno-disk-guard.service` drop-in): `CACHE_MAX_BYTES`,
  `CACHE_MAX_AGE_DAYS`, `DOCKER_KEEP`, `HIGH_WATER_PCT`, `ROOTS`.
- If DiskPressure happens again: `df -h /`, `sudo du -xh --max-depth=2 / | sort -rh | head`; once `/` has more than
  10% free the taint lifts by itself within about 5 minutes. Then check `kubectl get deploy,sts -A` for workloads whose
  `imagePullPolicy: Never` image was deleted (`ErrImageNeverPull`).
- Tests: `tests/unit/disk-guard.test.ts` runs the script against a temporary tree.
