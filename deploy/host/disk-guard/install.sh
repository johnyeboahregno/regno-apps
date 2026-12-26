#!/usr/bin/env bash
# Installs the Regno disk guard on this server (run as root; safe to run again). See docs/disk-guard.md.
set -euo pipefail
cd "$(dirname "$0")"
install -o root -g root -m 755 regno-disk-guard /usr/local/sbin/regno-disk-guard
install -o root -g root -m 644 regno-disk-guard.service /etc/systemd/system/regno-disk-guard.service
install -o root -g root -m 644 regno-disk-guard.timer /etc/systemd/system/regno-disk-guard.timer
install -d -o root -g root -m 755 /etc/systemd/journald.conf.d
install -o root -g root -m 644 journald-size.conf /etc/systemd/journald.conf.d/regno-size.conf
systemctl daemon-reload
systemctl restart systemd-journald
systemctl enable --now regno-disk-guard.timer
systemctl start regno-disk-guard.service
systemctl list-timers regno-disk-guard.timer --no-pager
