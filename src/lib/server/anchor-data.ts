// The /anchor data (#28, ADR 0006). plan.json and progress.json describe a private repository's plans and this repository is
// public, so they are NEVER committed (.gitignore): scripts/build-anchor-plan.ts and scripts/anchor-progress.ts write them on the
// machine that builds the app, and only server code imports them, so they reach a browser only inside a signed-in member's page.
// Without them the committed examples are used and the page says so.
import { buildRooms, itemIds } from '#lib/anchor/plan.ts';
import { emptySnapshot, isSnapshot, type Snapshot } from '#lib/anchor/progress.ts';
import planExample from '#lib/anchor/plan.example.json' with { type: 'json' };
import progressExample from '#lib/anchor/progress.example.json' with { type: 'json' };

const planFound = Object.values(import.meta.glob<unknown>('../anchor/plan.json', { eager: true, import: 'default' }));
const progressFound = Object.values(import.meta.glob<unknown>('../anchor/progress.json', { eager: true, import: 'default' }));

/** True when this build has no real plan: the page shows the example and says so. */
export const planMissing = planFound.length === 0;
export const ROOMS = buildRooms(planMissing ? planExample : planFound[0]);
export const ITEM_IDS = itemIds(ROOMS);

const progressRaw: unknown = progressFound.length ? progressFound[0] : progressExample;
if (progressFound.length && !isSnapshot(progressRaw, ITEM_IDS)) throw new Error('src/lib/anchor/progress.json does not match the plan');
/** Where progress starts after a restart: the local snapshot, else the example (only when it fits the plan in use). */
export const baseline: Snapshot = isSnapshot(progressRaw, ITEM_IDS) ? progressRaw : emptySnapshot();
