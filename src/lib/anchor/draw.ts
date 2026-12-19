// Geometry for drawing the /anchor house: how far a room has filled, and where its fill line sits.
import type { Room } from './plan.ts';

type Rect = { x: number; y: number; w: number; h: number };
type Line = { x1: number; y1: number; x2: number; y2: number };

/** Wide strips (attic, foundations, basement) fill from the left; rooms fill from the floor up. */
export const isStrip = (room: Pick<Room, 'rect'>): boolean => room.rect.w / room.rect.h > 4;

const clamp = (pct: number) => Math.min(100, Math.max(0, pct));

/** The filled part of a room at `pct` percent. */
export function fillRect(room: Pick<Room, 'rect'>, pct: number): Rect {
  const { x, y, w, h } = room.rect;
  const p = clamp(pct);
  if (isStrip(room)) return { x, y, w: (w * p) / 100, h };
  const fh = (h * p) / 100;
  return { x, y: y + h - fh, w, h: fh };
}

/**
 * The bright edge on the leading side of the fill (its top, or its right end for a strip), or null when the room is empty
 * or full: there is no edge to show then.
 */
export function fillEdge(room: Pick<Room, 'rect'>, pct: number): Line | null {
  const p = clamp(pct);
  if (p <= 0 || p >= 100) return null;
  const f = fillRect(room, p);
  if (isStrip(room)) return { x1: f.x + f.w, y1: f.y, x2: f.x + f.w, y2: f.y + f.h };
  return { x1: f.x, y1: f.y, x2: f.x + f.w, y2: f.y };
}
