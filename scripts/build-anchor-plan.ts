// Writes src/lib/anchor/plan.json, the /anchor plan snapshot, from the work plan's Markdown (ADR 0006). The snapshot describes a
// private repository's plans, so it is git-ignored and printed only as counts.
//   ANCHOR_PLAN_MD=<path to anchor-platform.md> node scripts/build-anchor-plan.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildRooms } from '#lib/anchor/plan.ts';
import { parsePlanMarkdown } from '#lib/anchor/plan-md.ts';

const source = process.env.ANCHOR_PLAN_MD;
if (!source) {
  console.error('Set ANCHOR_PLAN_MD to the work plan Markdown file.');
  process.exit(1);
}
const plan = parsePlanMarkdown(readFileSync(source, 'utf8'));
const rooms = buildRooms(plan); // throws on a missing phase, an empty phase or a repeated ID
writeFileSync(join(import.meta.dirname, '..', 'src', 'lib', 'anchor', 'plan.json'), JSON.stringify(plan, null, 2) + '\n');
console.log(`src/lib/anchor/plan.json: ${rooms.length} rooms, ${rooms.reduce((n, r) => n + r.items.length, 0)} items`);
