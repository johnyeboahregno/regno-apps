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
  /** One per dependency, from the phase built on (`from`) up to the phase that needs it (`to`). */
  edges: Edge[];
}

export const WIDTH = 1000;
const GUTTER = 64; // level labels on the left
const PAD = 16;
const GAP = 22;
export const BAND = 84;
export const NODE_H = 66;
const MAX_W = 272;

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
      const x1 = from.x + from.w / 2, y1 = from.y;
      const x2 = to.x + to.w / 2, y2 = to.y + to.h;
      const my = (y1 + y2) / 2;
      edges.push({ from: dep, to: r.id, d: `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}` });
    }
  }
  return { width: WIDTH, height, levels, level, rect, bandY, edges };
}

const clamp = (pct: number) => Math.min(100, Math.max(0, pct));

/** The filled part of a phase's block at `pct` percent: blocks fill from the bottom up. */
export function fillRect(r: Rect, pct: number): Rect {
  const fh = (r.h * clamp(pct)) / 100;
  return { x: r.x, y: r.y + r.h - fh, w: r.w, h: fh };
}

/** The bright line on top of the fill, or null when the block is empty or full: there is no edge to show then. */
export function fillEdge(r: Rect, pct: number): Line | null {
  const p = clamp(pct);
  if (p <= 0 || p >= 100) return null;
  const f = fillRect(r, p);
  return { x1: f.x, y1: f.y, x2: f.x + f.w, y2: f.y };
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
