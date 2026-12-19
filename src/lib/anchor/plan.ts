// The /anchor floor plan (#28). This file is committed, and this repository is public, so it holds only the house: each room's
// name, the phase it stands for and where it is drawn. What is in each phase (summary and items) comes from the private work
// plan, as a snapshot that is never committed (src/lib/server/anchor-data.ts, ADR 0006). Rectangles are in the drawing's own
// units (viewBox 0 0 1000 660).

export type ItemState = 'todo' | 'doing' | 'done';
export const ITEM_STATES: readonly ItemState[] = ['todo', 'doing', 'done'];

export interface Item { id: string; title: string }
export interface RoomLayout { id: string; name: string; phase: string; rect: { x: number; y: number; w: number; h: number } }
export interface Room extends RoomLayout { summary: string; items: Item[] }

/** One room per phase of the plan: phase D, then 0 to 9. The `phase` key is how the plan's sections are matched to rooms. */
export const LAYOUT: RoomLayout[] = [
  { id: 'blueprint', name: 'Blueprint', phase: 'D', rect: { x: 40, y: 200, w: 200, h: 150 } },
  { id: 'control-room', name: 'Control room', phase: '5', rect: { x: 240, y: 200, w: 200, h: 150 } },
  { id: 'living-room', name: 'Living room', phase: '3', rect: { x: 440, y: 200, w: 320, h: 150 } },
  { id: 'kitchen', name: 'Kitchen', phase: '4', rect: { x: 40, y: 350, w: 260, h: 160 } },
  { id: 'hallway', name: 'Hallway', phase: '1', rect: { x: 300, y: 350, w: 120, h: 160 } },
  { id: 'plumbing', name: 'Plumbing', phase: '2', rect: { x: 420, y: 350, w: 150, h: 160 } },
  { id: 'garage', name: 'Garage', phase: '6', rect: { x: 570, y: 350, w: 190, h: 160 } },
  { id: 'attic', name: 'Attic', phase: '9', rect: { x: 170, y: 140, w: 460, h: 60 } },
  { id: 'foundations', name: 'Foundations', phase: '0', rect: { x: 30, y: 510, w: 740, h: 40 } },
  { id: 'basement', name: 'Basement', phase: '8', rect: { x: 40, y: 570, w: 720, h: 70 } },
  { id: 'factory-wing', name: 'Factory wing', phase: '7', rect: { x: 830, y: 290, w: 140, h: 220 } }
];

/** The plan snapshot's shape: per phase key, a summary and the items with their plan IDs. */
export type PlanData = Record<string, { summary: string; items: Item[] }>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks a plan snapshot and lays it into the house. Throws on the first problem, so a bad snapshot fails the tests and the build
 * instead of drawing a broken plan. Every phase in the layout must be present with at least one item; item IDs are unique.
 */
export function buildRooms(raw: unknown, layout: RoomLayout[] = LAYOUT): Room[] {
  if (!isObject(raw)) throw new Error('The plan must be an object keyed by phase');
  const seen = new Set<string>();
  return layout.map((room) => {
    const phase = raw[room.phase];
    if (!isObject(phase)) throw new Error(`Phase ${room.phase} is missing from the plan`);
    if (typeof phase.summary !== 'string' || !Array.isArray(phase.items) || phase.items.length === 0) {
      throw new Error(`Phase ${room.phase} needs a summary and at least one item`);
    }
    const items = phase.items.map((it: unknown) => {
      if (!isObject(it) || typeof it.id !== 'string' || !it.id || typeof it.title !== 'string' || !it.title) {
        throw new Error(`Phase ${room.phase} has an item without an id or title`);
      }
      if (seen.has(it.id)) throw new Error(`Item ${it.id} appears twice`);
      seen.add(it.id);
      return { id: it.id, title: it.title };
    });
    return { ...room, summary: phase.summary, items };
  });
}

export const itemIds = (rooms: Room[]): ReadonlySet<string> => new Set(rooms.flatMap((r) => r.items.map((i) => i.id)));
