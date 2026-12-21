// Geometry for /anchor's levels of the solution (src/lib/anchor/draw.ts): where each phase sits, the lines between phases, how
// blocks fill, and how a goal wraps onto its block.
import { describe, expect, it } from 'vitest';
import { barRect, layoutLevels, WIDTH, wrapText } from '../../src/lib/anchor/draw.ts';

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

  it('draws one straight, angled line per dependency, from the top of the phase built on to the bottom of the phase that needs it', () => {
    expect(layout.edges).toHaveLength(plan.reduce((n, p) => n + p.dependsOn.length, 0));
    for (const e of layout.edges) {
      expect(e.d).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/); // a straight segment: no curves
      const from = layout.rect.get(e.from)!, to = layout.rect.get(e.to)!;
      const [start, end] = e.d.slice(1).split('L');
      expect(start).toBe(`${from.x + from.w / 2} ${from.y}`);
      expect(end.endsWith(` ${to.y + to.h}`)).toBe(true);
      expect(Math.abs(Number(end.split(' ')[0]) - (from.x + from.w / 2))).toBeGreaterThanOrEqual(6); // always angled
    }
  });

  it('orders a level by where its dependencies sit, so lines stay short', () => {
    // 3 builds on 2 only; 4 builds on 1 and 2 (both directly below): either way they sit side by side over phase 2.
    const two = layout.rect.get('2')!;
    for (const id of ['3', '4']) expect(Math.abs(layout.rect.get(id)!.x + layout.rect.get(id)!.w / 2 - (two.x + two.w / 2))).toBeLessThan(300);
  });
});

describe('anchor progress bar', () => {
  const r = { x: 40, y: 200, w: 200, h: 76 };
  it('is inset from the card and as long as the phase is done', () => {
    expect(barRect(r, 0).w).toBe(0);
    expect(barRect(r, 50)).toEqual({ x: 54, y: 270, w: 86, h: 4 });
    expect(barRect(r, 100).w).toBe(172);
  });
  it('never goes past the card, whatever percentage it is given', () => {
    expect(barRect(r, 140).w).toBe(172);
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
