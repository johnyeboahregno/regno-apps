// Geometry for drawing /anchor as levels of the solution: where each phase sits (its level comes from what it depends on), the
// lines between a phase and the phases it builds on, how far a phase has filled, and how its goal wraps onto its block.
import { levelsOf, type Room } from './plan.ts';

export type Rect = { x: number; y: number; w: number; h: number };
type Line = { x1: number; y1: number; x2: number; y2: number };

export interface Edge { from: string; to: string; d: string }
export interface Layout {
  width: number;
  height: number;
  /** Number of levels; level 0 is drawn at the bottom. */
  levels: number;
  level: Map<string, number>;
  rect: Map<string, Rect>;
  /** The vertical middle of each level's band, for its label. */
  bandY: number[];
  /** One per dependency, a straight line from the phase built on (`from`) up to the phase that needs it (`to`). */
  edges: Edge[];
}

export const WIDTH = 1000;
const GUTTER = 64; // level labels on the left
const PAD = 20;
const GAP = 48;
export const BAND = 124;
export const NODE_H = 76;
const MAX_W = 240;

/**
 * Lays the phases out by level. Within a level, phases are ordered by where the phases they depend on sit (the average of their
 * positions), then by plan order, so the lines between levels stay short and rarely cross.
 */
export function layoutLevels(rooms: Pick<Room, 'id' | 'dependsOn'>[]): Layout {
  const level = levelsOf(rooms);
  const levels = Math.max(...level.values()) + 1;
  const order = new Map(rooms.map((r, i) => [r.id, i]));
  const height = PAD * 2 + levels * BAND;
  const rect = new Map<string, Rect>();
  const centre = new Map<string, number>();
  const bandY: number[] = [];

  for (let l = 0; l < levels; l++) {
    const row = rooms.filter((r) => level.get(r.id) === l);
    const key = (r: Pick<Room, 'id' | 'dependsOn'>) => {
      const xs = r.dependsOn.map((d) => centre.get(d)).filter((x): x is number => x !== undefined);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : WIDTH / 2;
    };
    row.sort((a, b) => key(a) - key(b) || order.get(a.id)! - order.get(b.id)!);
    const area = WIDTH - GUTTER - PAD;
    const w = Math.min(MAX_W, (area - GAP * (row.length - 1)) / row.length);
    const total = row.length * w + GAP * (row.length - 1);
    const x0 = GUTTER + (area - total) / 2;
    const bandTop = height - PAD - (l + 1) * BAND;
    bandY[l] = bandTop + BAND / 2;
    const y = bandTop + (BAND - NODE_H) / 2;
    row.forEach((r, i) => {
      const x = x0 + i * (w + GAP);
      rect.set(r.id, { x, y, w, h: NODE_H });
      centre.set(r.id, x + w / 2);
    });
  }

  const edges: Edge[] = [];
  for (const r of rooms) {
    const to = rect.get(r.id)!;
    for (const dep of r.dependsOn) {
      const from = rect.get(dep)!;
      // Straight and angled only: from the top of the phase built on to the bottom of the phase that needs it. A line that
      // would run exactly straight up is nudged sideways, so it still reads as angled.
      const x1 = from.x + from.w / 2, y1 = from.y;
      const direct = to.x + to.w / 2;
      const x2 = Math.abs(direct - x1) < 6 ? direct + 14 : direct;
      const y2 = to.y + to.h;
      edges.push({ from: dep, to: r.id, d: `M${x1} ${y1}L${x2} ${y2}` });
    }
  }
  return { width: WIDTH, height, levels, level, rect, bandY, edges };
}

const clamp = (pct: number) => Math.min(100, Math.max(0, pct));

/** The progress bar along the bottom of a phase: inset from the card's edges, as long as the phase is done. */
export function barRect(r: Rect, pct: number): Rect {
  const inset = 14;
  return { x: r.x + inset, y: r.y + r.h - 6, w: ((r.w - 2 * inset) * clamp(pct)) / 100, h: 4 };
}

/** Breaks `text` into at most `maxLines` lines of at most `maxChars`, ending with … when it does not all fit. */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const cut = (s: string) => s.slice(0, Math.max(1, maxChars - 1)).trimEnd() + '…';
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= maxChars || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  const shown = lines.slice(0, maxLines).map((l) => (l.length > maxChars ? cut(l) : l));
  if (lines.length > maxLines) {
    const last = shown[maxLines - 1];
    shown[maxLines - 1] = last.endsWith('…') ? last : last.length < maxChars ? `${last}…` : cut(last);
  }
  return shown;
}
