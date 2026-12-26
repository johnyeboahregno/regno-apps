// deploy/host/disk-guard/regno-disk-guard: removes oversized or stale .angular/cache directories (the cause of the
// 2026-12-26 DiskPressure outage) and nothing else. Runs the real script against a temporary tree.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = join(process.cwd(), 'deploy/host/disk-guard/regno-disk-guard');
let root: string;

function cache(repo: string, bytes: number): string {
  const dir = join(root, repo, 'angular/libraries/.angular/cache');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'chunk.bin'), Buffer.alloc(bytes));
  return dir;
}

function age(path: string, days: number) {
  const t = Date.now() / 1000 - days * 86400;
  utimesSync(path, t, t);
}

function guard(env: Record<string, string> = {}): string {
  return execFileSync('bash', [script], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      ROOTS: root,
      MOUNT: root,
      CACHE_MAX_BYTES: String(1024 * 1024),
      HIGH_WATER_PCT: '101',
      SKIP_DOCKER: '1',
      SKIP_JOURNAL: '1',
      ...env
    }
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'disk-guard-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('regno-disk-guard', () => {
  it('removes an Angular cache larger than the cap and keeps a small one', () => {
    const big = cache('big', 2 * 1024 * 1024);
    const small = cache('small', 1024);
    const out = guard();
    expect(existsSync(big)).toBe(false);
    expect(existsSync(small)).toBe(true);
    expect(out).toContain(`remove ${big}`);
  });

  it('removes an Angular cache untouched for longer than the age limit', () => {
    const old = cache('old', 1024);
    age(join(old, 'chunk.bin'), 30);
    age(old, 30);
    guard();
    expect(existsSync(old)).toBe(false);
  });

  it('never touches anything that is not an .angular/cache directory', () => {
    const src = join(root, 'repo/src');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'big.bin'), Buffer.alloc(2 * 1024 * 1024));
    const nm = join(root, 'repo/node_modules/.cache');
    mkdirSync(nm, { recursive: true });
    writeFileSync(join(nm, 'big.bin'), Buffer.alloc(2 * 1024 * 1024));
    guard();
    expect(existsSync(join(src, 'big.bin'))).toBe(true);
    expect(existsSync(join(nm, 'big.bin'))).toBe(true);
    // the .angular parent stays; only cache/ goes
    const big = cache('repo', 2 * 1024 * 1024);
    guard();
    expect(existsSync(big)).toBe(false);
    expect(existsSync(join(root, 'repo/angular/libraries/.angular'))).toBe(true);
  });

  it('removes nothing in a dry run', () => {
    const big = cache('big', 2 * 1024 * 1024);
    const out = guard({ DRY_RUN: '1' });
    expect(existsSync(big)).toBe(true);
    expect(out).toContain('would run: rm -rf');
  });

  it('warns when the disk is still above the high-water mark', () => {
    const out = guard({ HIGH_WATER_PCT: '0' });
    expect(out).toContain('WARNING');
  });

  it('never prunes k3s images (imagePullPolicy: Never apps cannot pull them back)', () => {
    const body = readFileSync(script, 'utf8')
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n');
    expect(body).not.toMatch(/crictl\s+rmi|ctr\b.*\brm\b/);
  });

  it('is installed hourly with a journald size cap', () => {
    const dir = join(process.cwd(), 'deploy/host/disk-guard');
    expect(readFileSync(join(dir, 'regno-disk-guard.timer'), 'utf8')).toMatch(/OnUnitActiveSec=1h/);
    expect(readFileSync(join(dir, 'journald-size.conf'), 'utf8')).toMatch(/SystemMaxUse=1G/);
    expect(readFileSync(join(dir, 'install.sh'), 'utf8')).toMatch(/enable --now regno-disk-guard\.timer/);
  });
});
