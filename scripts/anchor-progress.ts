// Records progress on /anchor (ADR 0006): updates the local snapshot src/lib/anchor/progress.json (git-ignored), so the next build
// carries it, and pushes the same update to the live page (and so to every open /anchor over SSE) when it has the push token.
//   node scripts/anchor-progress.ts --set 4.5=done --set 4.6=doing --note "Recorder writes to Mongo"
// The token is ANCHOR_PROGRESS_TOKEN, or else the file ~/.config/regno/anchor-progress.token (ANCHOR_PROGRESS_TOKEN_FILE to
// move it). ANCHOR_PROGRESS_URL defaults to https://apps.regno.ai/anchor/api/progress.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { buildRooms, itemIds } from '#lib/anchor/plan.ts';
import { applyUpdate, emptySnapshot, isSnapshot, overallPercent, type Snapshot } from '#lib/anchor/progress.ts';

const dir = join(import.meta.dirname, '..', 'src', 'lib', 'anchor');
const planFile = join(dir, 'plan.json');
const progressFile = join(dir, 'progress.json');

export function parseArgs(argv: string[]): { updates: { id: string; state: string }[]; note?: string } {
  const updates: { id: string; state: string }[] = [];
  let note: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--set') {
      const m = /^([^=]+)=(.+)$/.exec(argv[++i] ?? '');
      if (!m) throw new Error('--set needs ID=state, for example --set 4.5=done');
      updates.push({ id: m[1].toUpperCase(), state: m[2] });
    } else if (argv[i] === '--note') {
      note = argv[++i];
    } else {
      throw new Error(`Unknown argument: ${argv[i]}`);
    }
  }
  return { updates, note };
}

/** The push token: the environment variable first, then the token file. Undefined when neither has one. */
export function pushToken(
  env: Record<string, string | undefined>,
  read: (file: string) => string | undefined = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : undefined),
  home: string = homedir()
): string | undefined {
  const fromEnv = env.ANCHOR_PROGRESS_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  const file = env.ANCHOR_PROGRESS_TOKEN_FILE || join(home, '.config', 'regno', 'anchor-progress.token');
  return read(file)?.trim() || undefined;
}

async function main() {
  if (!existsSync(planFile)) throw new Error('No plan snapshot. Run scripts/build-anchor-plan.ts first.');
  const rooms = buildRooms(JSON.parse(readFileSync(planFile, 'utf8')));
  const ids = itemIds(rooms);
  const raw: unknown = existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, 'utf8')) : emptySnapshot();
  const current: Snapshot = isSnapshot(raw, ids) ? raw : emptySnapshot();

  const args = parseArgs(process.argv.slice(2));
  const body = { ...(args.updates.length ? { updates: args.updates } : {}), ...(args.note ? { note: args.note } : {}) };
  const result = applyUpdate(current, body, ids);
  if (!result.ok) throw new Error(result.error);
  writeFileSync(progressFile, JSON.stringify(result.snapshot, null, 2) + '\n');
  console.log(`Local snapshot: ${overallPercent(rooms, result.snapshot.states)}% overall, rev ${result.snapshot.rev}`);

  const token = pushToken(process.env);
  if (!token) {
    console.error('NOT PUSHED to the live page: no token in ANCHOR_PROGRESS_TOKEN or ~/.config/regno/anchor-progress.token. Only the next deploy will carry it.');
    return;
  }
  const url = process.env.ANCHOR_PROGRESS_URL ?? 'https://apps.regno.ai/anchor/api/progress';
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`Push to ${new URL(url).host} failed: ${res.status} ${text}`);
  console.log(`Pushed to ${new URL(url).host}: ${res.status} ${text}`);
}

if (import.meta.main) main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
