// Geometry for the /anchor house (src/lib/anchor/draw.ts): how rooms and strips fill, and where the glowing fill line sits.
import { describe, expect, it } from 'vitest';
import { fillEdge, fillRect, isStrip } from '../../src/lib/anchor/draw.ts';
import { LAYOUT } from '../../src/lib/anchor/plan.ts';

const room = { rect: { x: 40, y: 200, w: 200, h: 150 } };
const strip = { rect: { x: 30, y: 510, w: 740, h: 40 } };

describe('anchor house drawing', () => {
  it('treats the attic, foundations and basement as strips and the rest as rooms', () => {
    const strips = LAYOUT.filter(isStrip).map((r) => r.id).sort();
    expect(strips).toEqual(['attic', 'basement', 'foundations']);
  });

  it('fills a room from the floor up', () => {
    expect(fillRect(room, 0)).toEqual({ x: 40, y: 350, w: 200, h: 0 });
    expect(fillRect(room, 40)).toEqual({ x: 40, y: 290, w: 200, h: 60 });
    expect(fillRect(room, 100)).toEqual(room.rect);
  });

  it('fills a strip from the left', () => {
    expect(fillRect(strip, 50)).toEqual({ x: 30, y: 510, w: 370, h: 40 });
  });

  it('never fills outside the room, whatever percentage it is given', () => {
    expect(fillRect(room, 140)).toEqual(room.rect);
    expect(fillRect(room, -10).h).toBe(0);
  });

  it('puts the fill line on top of a room and at the right end of a strip', () => {
    expect(fillEdge(room, 40)).toEqual({ x1: 40, y1: 290, x2: 240, y2: 290 });
    expect(fillEdge(strip, 50)).toEqual({ x1: 400, y1: 510, x2: 400, y2: 550 });
  });

  it('draws no fill line when a room is empty or full', () => {
    expect(fillEdge(room, 0)).toBeNull();
    expect(fillEdge(room, 100)).toBeNull();
    expect(fillEdge(strip, 120)).toBeNull();
  });
});
