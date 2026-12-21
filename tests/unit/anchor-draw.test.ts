// Geometry for /anchor's levels of the solution (src/lib/anchor/draw.ts): where each phase sits, the lines between phases, how
// blocks fill, and how a goal wraps onto its block.
import { describe, expect, it } from 'vitest';
import { barRect, elbowPath, layoutLevels, pathHits, segmentHits, WIDTH, wrapText } from '../../src/lib/anchor/draw.ts';

const plan = Object.entries({
  D: [], 0: ['D'], 1: ['0'], 2: ['1'], 3: ['2'], 4: ['1', '2'], 5: ['4'], 6: ['5'], 7: ['4'], 8: ['2', '3'], 9: ['3', '4']
} as Record<string, string[]>).map(([id, dependsOn]) => ({ id, dependsOn }));

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('anchor levels layout', () => {
  const layout = layoutLevels(plan);

  it('has one band per level and draws every phase on its level', () => {
    expect(layout.levels).toBe(7);
    expect(layout.bandY).toHaveLength(7);
    expect(layout.rect.size).toBe(plan.length);
    expect(layout.rect.get('3')!.y).toBe(layout.rect.get('4')!.y); // same level, same row
  });

  it('draws every phase above everything it depends on', () => {
    for (const p of plan) for (const d of p.dependsOn) expect(layout.rect.get(p.id)!.y).toBeLessThan(layout.rect.get(d)!.y);
  });

  it('keeps every block inside the drawing, without overlaps', () => {
    const rects = [...layout.rect.values()];
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(WIDTH);
      expect(r.y + r.h).toBeLessThanOrEqual(layout.height);
    }
    rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
  });

  it('draws one elbow per dependency: up out of the phase built on, across, then up into the phase that needs it (two corners or more)', () => {
    expect(layout.edges).toHaveLength(plan.reduce((n, p) => n + p.dependsOn.length, 0));
    for (const e of layout.edges) {
      expect(e.d).toMatch(/^M[-\d.]+ [-\d.]+(L[-\d.]+ [-\d.]+){3}$/); // four points: three runs, two corners
      const pts = parse(e.d);
      const from = layout.rect.get(e.from)!, to = layout.rect.get(e.to)!;
      expect(pts[0][1]).toBe(from.y);
      expect(pts[0][0]).toBeGreaterThanOrEqual(from.x);
      expect(pts[0][0]).toBeLessThanOrEqual(from.x + from.w);
      expect(pts[3][1]).toBe(to.y + to.h);
      expect(pts[3][0]).toBeGreaterThanOrEqual(to.x);
      expect(pts[3][0]).toBeLessThanOrEqual(to.x + to.w + 14);
      expect(pts[1][0]).toBe(pts[0][0]); // leaves vertically
      expect(pts[2][1]).toBe(pts[1][1]); // runs across
      expect(pts[3][0]).toBe(pts[2][0]); // arrives vertically
      expect(Math.abs(pts[3][0] - pts[0][0])).toBeGreaterThanOrEqual(6); // the across run is visible
    }
  });

  it('keeps nearly every elbow clear of the phases it does not join', () => {
    let blocked = 0;
    for (const e of layout.edges) {
      const others = [...layout.rect].filter(([id]) => id !== e.from && id !== e.to).map(([, r]) => r);
      if (others.some((r) => pathHits(parse(e.d), r))) blocked++;
    }
    expect(blocked).toBeLessThanOrEqual(BLOCKED_MAX);
  });
});

const parse = (d: string): [number, number][] =>
  d.slice(1).split('L').map((p) => p.split(' ').map(Number) as [number, number]);
const BLOCKED_MAX = 2;

describe('anchor line routing', () => {
  const box = (x: number, y: number) => ({ x, y, w: 100, h: 60 });
  it('finds whether a straight segment crosses a box', () => {
    expect(segmentHits(0, 0, 300, 0, box(100, -10))).toBe(true);
    expect(segmentHits(0, 0, 300, 0, box(100, 40))).toBe(false);
    expect(segmentHits(0, 200, 300, 200, box(100, 0))).toBe(false);
  });
  it('routes an elbow around a phase in the way when another route is clear', () => {
    const from = box(100, 300), to = box(100, 0);
    const block = { x: 140, y: 150, w: 20, h: 40 }; // sits in the middle of the straight column; the edges are clear
    const pts = elbowPath(from, to, [block]);
    expect(pathHits(pts, block)).toBe(false);
    expect(pts).toHaveLength(4);
  });
  it('still returns a route when every route is blocked', () => {
    const from = box(100, 300), to = box(100, 0);
    const wall = { x: 0, y: 100, w: 400, h: 100 };
    const pts = elbowPath(from, to, [wall]);
    expect(pts).toHaveLength(4);
    expect(pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
  });
});

describe('anchor progress bar', () => {
  const r = { x: 40, y: 200, w: 200, h: 88 };
  it('is inset from the card and as long as the phase is done', () => {
    expect(barRect(r, 0).w).toBe(0);
    expect(barRect(r, 50)).toEqual({ x: 52, y: 276, w: 88, h: 5 });
    expect(barRect(r, 100).w).toBe(176);
  });
  it('never goes past the card, whatever percentage it is given', () => {
    expect(barRect(r, 140).w).toBe(176);
    expect(barRect(r, -10).w).toBe(0);
  });
});

describe('anchor goal wrapping', () => {
  it('wraps on words within the width', () => {
    expect(wrapText('Live gateway (Go) and VWR live client', 20, 2)).toEqual(['Live gateway (Go)', 'and VWR live client']);
  });
  it('ends with … when the goal does not fit', () => {
    const lines = wrapText('Migrate the rest of the platform; remove RabbitMQ, SignalR and Redis; .NET 10', 24, 2);
    expect(lines).toHaveLength(2);
    expect(lines.every((l) => l.length <= 24)).toBe(true);
    expect(lines[1].endsWith('…')).toBe(true);
  });
  it('cuts a single word that is too long', () => {
    expect(wrapText('Supercalifragilistic', 8, 2)).toEqual(['Superca…']);
  });
});
