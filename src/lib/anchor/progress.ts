// Progress on the /anchor floor plan: item states, room and overall percentages, and how a pushed update is checked and applied.
// Shared by the server (store, push endpoint) and the page. Pure functions only, and no plan data: the rooms and item IDs are
// passed in, so nothing from the private snapshot is ever bundled into the page's JavaScript.
import { ITEM_STATES, type ItemState, type Room } from './plan.ts';

export interface Activity { at: string; text: string }
export interface Snapshot {
  /** Moves on by one with every accepted update. */
  rev: number;
  updatedAt: string;
  /** Item ID → state. An item that is not listed is `todo`. */
  states: Record<string, ItemState>;
  /** Newest first, at most ACTIVITY_MAX. */
  activity: Activity[];
}

export const ACTIVITY_MAX = 50;
export const NOTE_MAX = 280;
export const UPDATES_MAX = 500;

export const emptySnapshot = (): Snapshot => ({ rev: 0, updatedAt: new Date(0).toISOString(), states: {}, activity: [] });

export const stateOf = (states: Record<string, ItemState>, id: string): ItemState => states[id] ?? 'todo';

const credit = (s: ItemState) => (s === 'done' ? 1 : s === 'doing' ? 0.5 : 0);

/** Done counts whole, doing counts half. Rounded, but never shown as 100 unless every item is done. */
function percent(ids: string[], states: Record<string, ItemState>): number {
  if (ids.length === 0) return 0;
  const exact = (ids.reduce((sum, id) => sum + credit(stateOf(states, id)), 0) / ids.length) * 100;
  const shown = Math.round(exact);
  return shown === 100 && exact < 100 ? 99 : shown;
}

export const roomPercent = (room: Room, states: Record<string, ItemState>): number => percent(room.items.map((i) => i.id), states);

/** Weighted by item count, so a big room counts for more. */
export const overallPercent = (rooms: Room[], states: Record<string, ItemState>): number =>
  percent(rooms.flatMap((r) => r.items.map((i) => i.id)), states);

export function roomState(room: Room, states: Record<string, ItemState>): ItemState {
  const all = room.items.map((i) => stateOf(states, i.id));
  if (all.every((s) => s === 'done')) return 'done';
  if (all.every((s) => s === 'todo')) return 'todo';
  return 'doing';
}

export const isComplete = (states: Record<string, ItemState>, rooms: Room[]) => rooms.every((r) => roomState(r, states) === 'done');

const isState = (v: unknown): v is ItemState => typeof v === 'string' && (ITEM_STATES as readonly string[]).includes(v);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A whole snapshot (the baseline): known items, known states, well-formed feed. */
export function isSnapshot(v: unknown, ids: ReadonlySet<string>): v is Snapshot {
  if (!isObject(v) || typeof v.rev !== 'number' || typeof v.updatedAt !== 'string') return false;
  if (!isObject(v.states) || !Object.entries(v.states).every(([k, s]) => ids.has(k) && isState(s))) return false;
  return Array.isArray(v.activity) && v.activity.every((a) => isObject(a) && typeof a.at === 'string' && typeof a.text === 'string');
}

export type UpdateResult = { ok: true; snapshot: Snapshot } | { ok: false; error: string };

/**
 * A pushed update: `{ updates?: [{ id, state }], note?: string }`, at least one of the two. Every ID must be a plan item and
 * every state one of todo, doing, done; otherwise nothing is applied. Returns a new snapshot; the one given is not changed.
 */
export function applyUpdate(current: Snapshot, body: unknown, ids: ReadonlySet<string>, now: () => Date = () => new Date()): UpdateResult {
  if (!isObject(body)) return { ok: false, error: 'Send a JSON object.' };
  const { updates, note } = body;
  if (updates === undefined && note === undefined) return { ok: false, error: 'Send updates, a note, or both.' };

  const next: Record<string, ItemState> = { ...current.states };
  if (updates !== undefined) {
    if (!Array.isArray(updates)) return { ok: false, error: 'updates must be a list.' };
    if (updates.length > UPDATES_MAX) return { ok: false, error: `At most ${UPDATES_MAX} updates at once.` };
    for (const u of updates) {
      if (!isObject(u) || typeof u.id !== 'string' || !ids.has(u.id)) return { ok: false, error: `Unknown item: ${isObject(u) ? String(u.id) : '?'}` };
      if (!isState(u.state)) return { ok: false, error: `Unknown state for ${u.id}: use todo, doing or done.` };
      next[u.id] = u.state;
    }
  }

  let activity = current.activity;
  const at = now().toISOString();
  if (note !== undefined) {
    if (typeof note !== 'string' || note.trim() === '') return { ok: false, error: 'note must be text.' };
    if (note.length > NOTE_MAX) return { ok: false, error: `note is longer than ${NOTE_MAX} characters.` };
    activity = [{ at, text: note.trim() }, ...activity].slice(0, ACTIVITY_MAX);
  }
  return { ok: true, snapshot: { rev: current.rev + 1, updatedAt: at, states: next, activity } };
}
