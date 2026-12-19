// Geometry for /anchor's levels of the solution (src/lib/anchor/draw.ts): where each phase sits, the lines between phases, how
// blocks fill, and how a goal wraps onto its block.
import { describe, expect, it } from 'vitest';
import { fillEdge, fillRect, layoutLevels, WIDTH, wrapText } from '../../src/lib/anchor/draw.ts';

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

  it('draws one line per dependency, from the top of the phase built on to the bottom of the phase that needs it', () => {
    expect(layout.edges).toHaveLength(plan.reduce((n, p) => n + p.dependsOn.length, 0));
    const e = layout.edges.find((x) => x.from === '2' && x.to === '4')!;
    const from = layout.rect.get('2')!, to = layout.rect.get('4')!;
    expect(e.d.startsWith(`M${from.x + from.w / 2} ${from.y}`)).toBe(true);
    expect(e.d.endsWith(`${to.x + to.w / 2} ${to.y + to.h}`)).toBe(true);
  });

  it('orders a level by where its dependencies sit, so lines stay short', () => {
    // 3 builds on 2 only; 4 builds on 1 and 2 (both directly below): either way they sit side by side over phase 2.
    const two = layout.rect.get('2')!;
    for (const id of ['3', '4']) expect(Math.abs(layout.rect.get(id)!.x + layout.rect.get(id)!.w / 2 - (two.x + two.w / 2))).toBeLessThan(300);
  });
});

describe('anchor block fill', () => {
  const r = { x: 40, y: 200, w: 200, h: 60 };
  it('fills a block from the bottom up and never outside it', () => {
    expect(fillRect(r, 0)).toEqual({ x: 40, y: 260, w: 200, h: 0 });
    expect(fillRect(r, 50)).toEqual({ x: 40, y: 230, w: 200, h: 30 });
    expect(fillRect(r, 140)).toEqual(r);
    expect(fillRect(r, -5).h).toBe(0);
  });
  it('puts the fill line on top of the fill, and none when empty or full', () => {
    expect(fillEdge(r, 50)).toEqual({ x1: 40, y1: 230, x2: 240, y2: 230 });
    expect(fillEdge(r, 0)).toBeNull();
    expect(fillEdge(r, 100)).toBeNull();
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
