// Records progress on /anchor (ADR 0006): updates the local snapshot src/lib/anchor/progress.json (git-ignored), so the next build
// carries it, and pushes the same update to the live page when ANCHOR_PROGRESS_TOKEN is set.
//   node scripts/anchor-progress.ts --set 4.5=done --set 4.6=doing --note "Recorder writes to Mongo"
//   ANCHOR_PROGRESS_URL defaults to https://apps.regno.ai/anchor/api/progress.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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

  const token = process.env.ANCHOR_PROGRESS_TOKEN;
  if (!token) { console.log('Not pushed: ANCHOR_PROGRESS_TOKEN is not set (the next deploy carries it).'); return; }
  const url = process.env.ANCHOR_PROGRESS_URL ?? 'https://apps.regno.ai/anchor/api/progress';
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  console.log(`Pushed to ${new URL(url).host}: ${res.status} ${await res.text()}`);
}

if (import.meta.main) main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
