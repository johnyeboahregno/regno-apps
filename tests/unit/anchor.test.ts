// /anchor (#28). The real plan and progress are never committed (ADR 0006): these tests use their own fixtures and the committed
// examples, and the data-loading tests hold for whichever snapshot this machine has.
import { describe, expect, it, vi } from 'vitest';
import { buildRooms, dependentsOf, itemIds, levelsOf, type ItemState, type Room } from '../../src/lib/anchor/plan.ts';
import { parsePlanMarkdown } from '../../src/lib/anchor/plan-md.ts';
import {
  ACTIVITY_MAX, applyUpdate, emptySnapshot, isComplete, isSnapshot, NOTE_MAX, overallPercent, roomPercent, roomState, stateOf,
  type Snapshot
} from '../../src/lib/anchor/progress.ts';
import planExample from '../../src/lib/anchor/plan.example.json' with { type: 'json' };
import progressExample from '../../src/lib/anchor/progress.example.json' with { type: 'json' };
import { baseline, ITEM_IDS, ROOMS } from '../../src/lib/server/anchor-data.ts';
import { bearerMatches, progressToken } from '../../src/lib/server/progress-token.ts';
import { createProgressStore } from '../../src/lib/server/progress-store.ts';
import { decide } from '../../src/lib/server/auth.ts';
import { ssePush } from '../../src/lib/sse.ts';
import { parseArgs, pushToken } from '../../scripts/anchor-progress.ts';

const room: Room = { id: 'r', phase: 'P', summary: '', dependsOn: [], items: [
  { id: 'r.1', title: 'a' }, { id: 'r.2', title: 'b' }, { id: 'r.3', title: 'c' }, { id: 'r.4', title: 'd' }
] };
const ids = new Set(['r.1', 'r.2', 'r.3', 'r.4']);
const snap = (states: Snapshot['states'] = {}): Snapshot => ({ ...emptySnapshot(), states });
const now = () => new Date('2026-12-19T12:00:00Z');

describe('ANC-2 levels of the solution', () => {
  const phases = (deps: Record<string, string[]>) => Object.entries(deps).map(([id, dependsOn]) => ({ id, dependsOn }));

  it('puts a phase one level above the highest phase it depends on', () => {
    // The shape of the real plan: phases 3 and 4 run side by side once phase 2 is done.
    const levels = levelsOf(phases({
      D: [], 0: ['D'], 1: ['0'], 2: ['1'], 3: ['2'], 4: ['1', '2'], 5: ['4'], 6: ['5'], 7: ['4'], 8: ['2', '3'], 9: ['3', '4']
    }));
    expect(Object.fromEntries(levels)).toEqual({ D: 0, 0: 1, 1: 2, 2: 3, 3: 4, 4: 4, 5: 5, 6: 6, 7: 5, 8: 5, 9: 5 });
  });
  it('moves a phase up when it gains a dependency on a higher phase', () => {
    expect(levelsOf(phases({ a: [], b: ['a'], c: ['a'] })).get('c')).toBe(1);
    expect(levelsOf(phases({ a: [], b: ['a'], c: ['a', 'b'] })).get('c')).toBe(2);
  });
  it('refuses dependencies that go round in a circle', () => {
    expect(() => levelsOf(phases({ a: ['c'], b: ['a'], c: ['b'] }))).toThrow(/circle/);
  });
  it('lists the phases that build on a phase', () => {
    expect(dependentsOf(phases({ a: [], b: ['a'], c: ['a', 'b'] }), 'a')).toEqual(['b', 'c']);
  });
});

describe('ANC-2 the plan snapshot', () => {
  it('builds the committed example into phases with their dependencies', () => {
    const rooms = buildRooms(planExample);
    expect(rooms).toHaveLength(Object.keys(planExample).length);
    expect(rooms.every((r) => r.items.length > 0)).toBe(true);
    expect(rooms.find((r) => r.id === '4')?.dependsOn).toEqual(['1', '2']);
  });
  it('treats a phase without dependsOn as a starting point', () => {
    const { dependsOn: _drop, ...plain } = planExample['0'];
    expect(buildRooms({ ...planExample, 0: plain }).find((r) => r.id === '0')?.dependsOn).toEqual([]);
  });
  it.each([
    ['not an object', []],
    ['a phase that is not an object', { ...planExample, 4: 'x' }],
    ['an empty phase', { ...planExample, 4: { summary: 'x', items: [] } }],
    ['an item without a title', { ...planExample, 4: { summary: 'x', items: [{ id: '4.1' }] } }],
    ['a repeated ID', { ...planExample, 4: { summary: 'x', items: [{ id: 'D.1', title: 'again' }] } }],
    ['no phases', {}],
    ['a dependency on a phase that is not in the plan', { ...planExample, 4: { ...planExample['4'], dependsOn: ['Z'] } }],
    ['a phase that depends on itself', { ...planExample, 4: { ...planExample['4'], dependsOn: ['4'] } }],
    ['dependencies in a circle', { ...planExample, D: { ...planExample.D, dependsOn: ['9'] } }]
  ])('refuses %s', (_name, raw) => {
    expect(() => buildRooms(raw)).toThrow();
  });
  it('is what this build loads: a valid plan in every room, and a baseline that fits it', () => {
    expect(ROOMS.length).toBeGreaterThan(0);
    expect(() => levelsOf(ROOMS)).not.toThrow();
    expect(ITEM_IDS.size).toBe(ROOMS.reduce((n, r) => n + r.items.length, 0));
    expect(isSnapshot(baseline, ITEM_IDS)).toBe(true);
  });
  it('commits an example progress snapshot that fits the example plan', () => {
    expect(isSnapshot(progressExample, itemIds(buildRooms(planExample)))).toBe(true);
  });
});

describe('ANC-2 reading the plan Markdown', () => {
  const md = [
    '# Plan', '', '## Phase overview', '', '| Phase | Room in tracker | Goal | Depends on |', '|---|---|---|---|',
    '| D | Blueprint | Design and decisions | — |', '| 0 | Foundations | Fixes and **hygiene** | D |', '',
    '## Phase D: Blueprint (design) ✅', '', '| ID | Item | Status |', '|---|---|---|',
    '| D.1 | Analysis of `the code` | Done |', '| D.2 | A [linked](x.md) decision | Done |', '',
    '## Phase 0: Foundations', '', '| ID | Item | Area |', '|---|---|---|', '| 0.1 | Rotate the secret | security |',
    '| 1.1 | Belongs to another phase | x |', '', '**Exit:** done.', '', '## Future', '| X.1 | not a phase | |'
  ].join('\n');
  it('takes phases from the headings, items from their tables and summaries from the overview', () => {
    expect(parsePlanMarkdown(md)).toEqual({
      D: { summary: 'Design and decisions', items: [{ id: 'D.1', title: 'Analysis of the code' }, { id: 'D.2', title: 'A linked decision' }], dependsOn: [] },
      0: { summary: 'Fixes and hygiene', items: [{ id: '0.1', title: 'Rotate the secret' }], dependsOn: ['D'] }
    });
  });
  it('reads Depends on by its heading, keeping only phase keys ("2 (hub)" is phase 2)', () => {
    const md = [
      '## Phase overview', '', '| Phase | Goal | Depends on |', '|---|---|---|',
      '| 1 | One | — |', '| 2 | Two | 1 |', '| 3 | Three | 1, 2 (hub) |', '',
      '## Phase 1: x', '| 1.1 | a |', '## Phase 2: y', '| 2.1 | b |', '## Phase 3: z', '| 3.1 | c |'
    ].join('\n');
    const plan = parsePlanMarkdown(md);
    expect([plan['1'].summary, plan['1'].dependsOn, plan['2'].dependsOn, plan['3'].dependsOn]).toEqual(['One', [], ['1'], ['1', '2']]);
  });
});

describe('ANC-3 percentages', () => {
  it('counts done as whole and doing as half', () => {
    expect(roomPercent(room, { 'r.1': 'done', 'r.2': 'doing' })).toBe(38); // 1.5 / 4 = 37.5
    expect(roomPercent(room, {})).toBe(0);
    expect(roomPercent(room, { 'r.1': 'done', 'r.2': 'done', 'r.3': 'done', 'r.4': 'done' })).toBe(100);
  });
  it('treats a missing item as todo', () => {
    expect(stateOf({}, 'r.1')).toBe('todo');
  });
  it('names the room state', () => {
    expect(roomState(room, {})).toBe('todo');
    expect(roomState(room, { 'r.3': 'doing' })).toBe('doing');
    expect(roomState(room, { 'r.1': 'done', 'r.2': 'done', 'r.3': 'done', 'r.4': 'done' })).toBe('done');
  });
  it('weights the overall figure by item count', () => {
    const other: Room = { ...room, id: 'o', items: [{ id: 'o.1', title: 'x' }] };
    expect(overallPercent([room, other], { 'o.1': 'done' })).toBe(20);
  });
  it('never shows 100 until everything is done, and only then is the house complete (ANC-4)', () => {
    const big: Room = { ...room, items: Array.from({ length: 300 }, (_, i) => ({ id: `b.${i}`, title: 'x' })) };
    const states: Record<string, ItemState> = Object.fromEntries(big.items.map((i) => [i.id, 'done' as const]));
    states['b.0'] = 'doing';
    expect(roomPercent(big, states)).toBe(99);
    expect(isComplete(states, [big])).toBe(false);
    states['b.0'] = 'done';
    expect(isComplete(states, [big])).toBe(true);
  });
});

describe('ANC-6 applying an update', () => {
  it('sets states, adds the note to the feed and moves the revision on', () => {
    const r = applyUpdate(snap(), { updates: [{ id: 'r.1', state: 'done' }], note: 'Built it' }, ids, now);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot.states['r.1']).toBe('done');
    expect(r.snapshot.rev).toBe(1);
    expect(r.snapshot.activity[0]).toEqual({ at: '2026-12-19T12:00:00.000Z', text: 'Built it' });
  });
  it('accepts a note on its own', () => {
    expect(applyUpdate(snap(), { note: 'Started' }, ids, now).ok).toBe(true);
  });
  it.each([
    ['nothing', {}],
    ['not an object', 'done'],
    ['an unknown item', { updates: [{ id: 'Z.99', state: 'done' }] }],
    ['an unknown state', { updates: [{ id: 'r.1', state: 'finished' }] }],
    ['a note that is too long', { note: 'x'.repeat(NOTE_MAX + 1) }],
    ['an empty note', { note: '   ' }],
    ['too many updates', { updates: Array.from({ length: 501 }, () => ({ id: 'r.1', state: 'done' })) }],
    ['updates that are not a list', { updates: { id: 'r.1', state: 'done' } }]
  ])('refuses %s', (_name, body) => {
    expect(applyUpdate(snap(), body, ids, now).ok).toBe(false);
  });
  it('keeps the feed to its limit, newest first', () => {
    let s = snap();
    for (let i = 0; i < ACTIVITY_MAX + 5; i++) {
      const r = applyUpdate(s, { note: `n${i}` }, ids, now);
      if (r.ok) s = r.snapshot;
    }
    expect(s.activity).toHaveLength(ACTIVITY_MAX);
    expect(s.activity[0].text).toBe(`n${ACTIVITY_MAX + 4}`);
  });
  it('does not change the snapshot it was given', () => {
    const s = snap();
    applyUpdate(s, { updates: [{ id: 'r.1', state: 'done' }] }, ids, now);
    expect(s.states).toEqual({});
  });
  it('refuses a snapshot with an unknown item or state', () => {
    expect(isSnapshot({ ...emptySnapshot(), states: { 'r.1': 'nearly' } }, ids)).toBe(false);
    expect(isSnapshot({ ...emptySnapshot(), states: { 'q.1': 'done' } }, ids)).toBe(false);
  });
});

describe('ANC-6 the push token', () => {
  it('is off when unset or too short', () => {
    expect(progressToken(undefined)).toBeNull();
    expect(progressToken('short')).toBeNull();
    expect(progressToken('x'.repeat(32))).toBe('x'.repeat(32));
  });
  it('matches only the exact bearer token', () => {
    const t = 'a'.repeat(40);
    expect(bearerMatches(`Bearer ${t}`, t)).toBe(true);
    expect(bearerMatches(`bearer ${t}`, t)).toBe(true);
    expect(bearerMatches(`Bearer ${t}x`, t)).toBe(false);
    expect(bearerMatches(t, t)).toBe(false);
    expect(bearerMatches(null, t)).toBe(false);
  });
  it('lets the push endpoint past the session check (it checks its own token)', () => {
    expect(decide('/anchor/api/progress', 'POST', new Headers(), false)).toBe('pass');
  });
  it('keeps the page and the event stream behind sign-in (ANC-1)', () => {
    expect(decide('/anchor', 'GET', new Headers({ accept: 'text/html' }), false)).toBe('sign-in');
    expect(decide('/anchor/events', 'GET', new Headers({ accept: 'text/event-stream' }), false)).toBe('deny');
  });
});

describe('ANC-5 the store and the event stream', () => {
  it('tells listeners about each change and stops when they leave', () => {
    const store = createProgressStore(snap(), ids);
    const seen: number[] = [];
    const leave = store.subscribe((s) => seen.push(s.rev));
    store.apply({ note: 'one' });
    leave();
    store.apply({ note: 'two' });
    expect(seen).toEqual([1]);
    expect(store.get().rev).toBe(2);
  });
  it('does not tell listeners about a refused update', () => {
    const store = createProgressStore(snap(), ids);
    const fn = vi.fn();
    store.subscribe(fn);
    expect(store.apply({}).ok).toBe(false);
    expect(fn).not.toHaveBeenCalled();
  });
  it('sends the snapshot first, then each change, then stops on abort', async () => {
    const store = createProgressStore(snap(), ids);
    const ctl = new AbortController();
    const reader = ssePush('progress', store.get, store.subscribe, ctl.signal, 60_000).getReader();
    const dec = new TextDecoder();
    expect(dec.decode((await reader.read()).value)).toMatch(/^event: progress\ndata: \{"rev":0/);
    store.apply({ note: 'hello' });
    expect(dec.decode((await reader.read()).value)).toMatch(/^event: progress\ndata: \{"rev":1/);
    ctl.abort();
    expect((await reader.read()).done).toBe(true);
  });
  it('pings while nothing changes', async () => {
    vi.useFakeTimers();
    try {
      const store = createProgressStore(snap(), ids);
      const ctl = new AbortController();
      const reader = ssePush('progress', store.get, store.subscribe, ctl.signal, 15_000).getReader();
      await reader.read();
      vi.advanceTimersByTime(15_000);
      expect(new TextDecoder().decode((await reader.read()).value)).toBe(': ping\n\n');
      ctl.abort();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ANC-7 the progress script', () => {
  it('reads --set and --note', () => {
    expect(parseArgs(['--set', '4.5=done', '--set', 'd.1=doing', '--note', 'Recorder works'])).toEqual({
      updates: [{ id: '4.5', state: 'done' }, { id: 'D.1', state: 'doing' }], note: 'Recorder works'
    });
  });
  it('refuses a malformed --set or an unknown argument', () => {
    expect(() => parseArgs(['--set', '4.5'])).toThrow();
    expect(() => parseArgs(['--force'])).toThrow();
  });

  it('finds the push token in the environment first, then in the token file, so updates reach the live page', () => {
    const files: Record<string, string> = { '/home/a/.config/regno/anchor-progress.token': 'from-file\n', '/x/t': ' moved ' };
    const read = (f: string) => files[f];
    expect(pushToken({ ANCHOR_PROGRESS_TOKEN: 'from-env' }, read, '/home/a')).toBe('from-env');
    expect(pushToken({}, read, '/home/a')).toBe('from-file');
    expect(pushToken({ ANCHOR_PROGRESS_TOKEN: '  ' }, read, '/home/a')).toBe('from-file');
    expect(pushToken({ ANCHOR_PROGRESS_TOKEN_FILE: '/x/t' }, read, '/home/a')).toBe('moved');
    expect(pushToken({}, read, '/home/b')).toBeUndefined();
  });
});
