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
export const NODE_H = 88;
/** The coloured header bar across the top of a phase card. */
export const HEAD_H = 30;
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
      const others = [...rect].filter(([id]) => id !== dep && id !== r.id).map(([, box]) => box);
      const path = elbowPath(from, to, others);
      edges.push({ from: dep, to: r.id, d: `M${path.map(([x, y]) => `${x} ${y}`).join('L')}` });
    }
  }
  return { width: WIDTH, height, levels, level, rect, bandY, edges };
}

/** Where a line may leave the top of a phase or land on the bottom of the phase that needs it: centre first, then outwards. */
const ATTACH = [0.5, 0.3, 0.7, 0.15, 0.85];
/** How far below the phase that needs it the horizontal run of a line goes. */
const RUN = 14;

/**
 * The route of a line from `from` (top edge) to `to` (bottom edge): up out of the phase built on, across in the gap just below
 * the phase that needs it, then up into it. That is an elbow with two corners, and the first and last runs are vertical. The
 * ends are chosen so no run crosses another phase; when none is clear, the route that crosses least is used.
 */
export function elbowPath(from: Rect, to: Rect, others: Rect[]): [number, number][] {
  const y1 = from.y, y2 = to.y + to.h;
  const channels = [y2 + RUN, (y1 + y2) / 2];
  let best: { pts: [number, number][]; hits: number } | null = null;
  for (const ch of channels) {
    for (const a of ATTACH) {
      for (const b of ATTACH) {
        const x1 = from.x + from.w * a;
        let x2 = to.x + to.w * b;
        if (Math.abs(x2 - x1) < 6) x2 = x1 + (x2 >= x1 ? 14 : -14); // always a visible jog, so at least two corners
        const pts: [number, number][] = [[x1, y1], [x1, ch], [x2, ch], [x2, y2]];
        const hits = others.filter((box) => pathHits(pts, box)).length;
        if (!best || hits < best.hits) best = { pts, hits };
        if (hits === 0) return pts;
      }
    }
  }
  return best!.pts;
}

/** True when any run of the route crosses the box. */
export function pathHits(pts: [number, number][], box: Rect): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    if (segmentHits(ax, ay, bx, by, box)) return true;
  }
  return false;
}

/** True when the segment crosses the box (Liang–Barsky clipping), with a small margin around the box. */
export function segmentHits(x1: number, y1: number, x2: number, y2: number, box: Rect, pad = 4): boolean {
  const xmin = box.x - pad, xmax = box.x + box.w + pad, ymin = box.y - pad, ymax = box.y + box.h + pad;
  const dx = x2 - x1, dy = y2 - y1;
  let t0 = 0, t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, x1 - xmin) && clip(dx, xmax - x1) && clip(-dy, y1 - ymin) && clip(dy, ymax - y1) && t0 <= t1;
}

const clamp = (pct: number) => Math.min(100, Math.max(0, pct));

/** The progress meter along the bottom of a card: inset from its edges, as long as the phase is done. */
export function barRect(r: Rect, pct: number): Rect {
  const inset = 12;
  return { x: r.x + inset, y: r.y + r.h - 12, w: ((r.w - 2 * inset) * clamp(pct)) / 100, h: 5 };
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
