// The /anchor plan model (#28): the phases of the work plan as levels of the solution. This repository is public, so nothing here
// names the plan's content: the phases, their goals, items and dependencies come from the private work plan as a snapshot that is
// never committed (src/lib/server/anchor-data.ts, ADR 0006). A phase's level is set by what it depends on, never placed by hand.

export type ItemState = 'todo' | 'doing' | 'done';
export const ITEM_STATES: readonly ItemState[] = ['todo', 'doing', 'done'];

export interface Item { id: string; title: string }
/** One phase of the plan. `id` is the phase key (D, 0, 1, …); `dependsOn` lists the phase keys it builds on. */
export interface Room { id: string; phase: string; summary: string; items: Item[]; dependsOn: string[] }

/** The plan snapshot's shape: per phase key, a summary (the phase's goal), the items with their plan IDs, and its dependencies. */
export type PlanData = Record<string, { summary: string; items: Item[]; dependsOn?: string[] }>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks a plan snapshot and turns it into phases. Throws on the first problem, so a bad snapshot fails the tests and the build
 * instead of drawing a broken plan: every phase needs a summary and at least one item, item IDs are unique, and dependencies
 * must name phases of the plan without going round in a circle.
 */
export function buildRooms(raw: unknown): Room[] {
  if (!isObject(raw)) throw new Error('The plan must be an object keyed by phase');
  const keys = Object.keys(raw);
  if (keys.length === 0) throw new Error('The plan has no phases');
  const seen = new Set<string>();
  const rooms = keys.map((key): Room => {
    const phase = raw[key];
    if (!isObject(phase)) throw new Error(`Phase ${key} is missing from the plan`);
    if (typeof phase.summary !== 'string' || !Array.isArray(phase.items) || phase.items.length === 0) {
      throw new Error(`Phase ${key} needs a summary and at least one item`);
    }
    const items = phase.items.map((it: unknown) => {
      if (!isObject(it) || typeof it.id !== 'string' || !it.id || typeof it.title !== 'string' || !it.title) {
        throw new Error(`Phase ${key} has an item without an id or title`);
      }
      if (seen.has(it.id)) throw new Error(`Item ${it.id} appears twice`);
      seen.add(it.id);
      return { id: it.id, title: it.title };
    });
    const deps = phase.dependsOn ?? [];
    if (!Array.isArray(deps) || deps.some((d) => typeof d !== 'string')) throw new Error(`Phase ${key}: dependsOn must list phase keys`);
    for (const d of deps) {
      if (!(d in raw)) throw new Error(`Phase ${key} depends on phase ${d}, which is not in the plan`);
      if (d === key) throw new Error(`Phase ${key} depends on itself`);
    }
    return { id: key, phase: key, summary: phase.summary, items, dependsOn: [...new Set(deps as string[])] };
  });
  levelsOf(rooms); // throws on a circle
  return rooms;
}

/**
 * Each phase's level: 0 when it depends on nothing, otherwise one above the highest phase it depends on, so everything a phase
 * builds on is drawn below it. Throws when the dependencies go round in a circle.
 */
export function levelsOf(rooms: Pick<Room, 'id' | 'dependsOn'>[]): Map<string, number> {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const level = new Map<string, number>();
  const visiting = new Set<string>();
  const visit = (id: string): number => {
    const known = level.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) throw new Error(`The plan's dependencies go round in a circle through phase ${id}`);
    visiting.add(id);
    const deps = byId.get(id)?.dependsOn ?? [];
    const l = deps.length ? 1 + Math.max(...deps.map(visit)) : 0;
    visiting.delete(id);
    level.set(id, l);
    return l;
  };
  for (const r of rooms) visit(r.id);
  return level;
}

/** The phases that build directly on `id`. */
export const dependentsOf = (rooms: Pick<Room, 'id' | 'dependsOn'>[], id: string): string[] =>
  rooms.filter((r) => r.dependsOn.includes(id)).map((r) => r.id);

export const itemIds = (rooms: Room[]): ReadonlySet<string> => new Set(rooms.flatMap((r) => r.items.map((i) => i.id)));
