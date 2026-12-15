import { describe, expect, it, vi } from 'vitest';
import { buildInfo } from '../../src/lib/build.ts';
import { ago, onlyKnown, parseRecent, recordOpen, RECENT_MAX } from '../../src/lib/recent.ts';
import { sseMessage, sseStream } from '../../src/lib/sse.ts';
import { cachedProbe, probeAll, probeApp, summarize, type AppStatus } from '../../src/lib/status.ts';

const app = { name: 'Lists', icon: '📝', url: 'https://list.regno.ai', summary: 'A list.' };
const reply = (status: number) => vi.fn(async () => ({ status }) as Response) as unknown as typeof fetch;
const st = (name: string, health: 'up' | 'down'): AppStatus => ({ name, health, ms: 1, code: 200, checkedAt: 'x' });

describe('probeApp', () => {
  it.each([200, 301, 401, 403, 404])('counts %i as up', async (code) => {
    expect((await probeApp(app, reply(code))).health).toBe('up');
  });
  it('counts a 5xx as down', async () => {
    const s = await probeApp(app, reply(503));
    expect(s).toMatchObject({ health: 'down', code: 503 });
  });
  it('counts a network error as down, with no timing', async () => {
    const s = await probeApp(app, vi.fn(async () => { throw new Error('boom'); }) as unknown as typeof fetch);
    expect(s).toMatchObject({ health: 'down', ms: null, code: null });
  });
  it('does not follow redirects and uses HEAD', async () => {
    const f = reply(302);
    await probeApp(app, f);
    expect(f).toHaveBeenCalledWith(app.url, expect.objectContaining({ method: 'HEAD', redirect: 'manual' }));
  });
  it('measures the round trip', async () => {
    let t = 1000;
    const s = await probeApp(app, reply(200), () => (t += 25));
    expect(s.ms).toBe(25);
  });
});

describe('probeAll and summarize', () => {
  it('one failing app does not hide the others', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.includes('bad')) throw new Error('x');
      return { status: 200 } as Response;
    }) as unknown as typeof fetch;
    const out = await probeAll([app, { ...app, name: 'Bad', url: 'https://bad.regno.ai' }], f);
    expect(out.map((s) => s.health)).toEqual(['up', 'down']);
    expect(summarize(out)).toEqual({ up: 1, down: 1 });
  });
});

describe('cachedProbe', () => {
  it('shares one probe within the ttl, then probes again', async () => {
    let t = 0;
    const run = vi.fn(async () => [st('a', 'up')]);
    const get = cachedProbe(run, 100, () => t);
    await get(); await get();
    expect(run).toHaveBeenCalledTimes(1);
    t = 150;
    await get();
    expect(run).toHaveBeenCalledTimes(2);
  });
  it('shares an in-flight probe between simultaneous callers', async () => {
    const run = vi.fn(async () => [st('a', 'up')]);
    const get = cachedProbe(run, 100, () => 0);
    await Promise.all([get(), get(), get()]);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('does not cache a failure', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue([st('a', 'up')]);
    const get = cachedProbe(run, 100, () => 0);
    await expect(get()).rejects.toThrow();
    await expect(get()).resolves.toHaveLength(1);
  });
});

describe('recent apps', () => {
  it.each([null, '', 'not json', '{}', '[1,"x",null]'])('reads %j as empty', (s) => {
    expect(parseRecent(s)).toEqual([]);
  });
  it('drops malformed entries and sorts newest first', () => {
    const s = JSON.stringify([{ name: 'a', at: 1 }, { name: 5, at: 2 }, { name: 'b', at: 3 }, { name: 'c' }]);
    expect(parseRecent(s).map((r) => r.name)).toEqual(['b', 'a']);
  });
  it('moves a reopened app to the front without a duplicate', () => {
    const list = recordOpen(recordOpen([], 'a', 1), 'b', 2);
    expect(recordOpen(list, 'a', 3).map((r) => r.name)).toEqual(['a', 'b']);
  });
  it('keeps at most RECENT_MAX', () => {
    let list = [] as ReturnType<typeof parseRecent>;
    for (let i = 0; i < RECENT_MAX + 4; i++) list = recordOpen(list, `app${i}`, i);
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0].name).toBe(`app${RECENT_MAX + 3}`);
  });
  it('hides apps that are no longer listed', () => {
    expect(onlyKnown([{ name: 'a', at: 1 }, { name: 'gone', at: 2 }], ['a'])).toEqual([{ name: 'a', at: 1 }]);
  });
  it('says how long ago', () => {
    expect(ago(0, 10_000)).toBe('just now');
    expect(ago(0, 5 * 60_000)).toBe('5 min ago');
    expect(ago(0, 3 * 3_600_000)).toBe('3 h ago');
    expect(ago(0, 2 * 86_400_000)).toBe('2 d ago');
  });
});

describe('buildInfo', () => {
  it('shortens the commit and normalises the time', () => {
    expect(buildInfo('0.2.0', 'abcdef1234', '2026-12-15T10:00:00Z')).toEqual({ version: '0.2.0', commit: 'abcdef1', builtAt: '2026-12-15T10:00:00.000Z' });
  });
  it('falls back to "unknown" for missing or malformed values', () => {
    expect(buildInfo('', '<script>', 'yesterday')).toEqual({ version: 'unknown', commit: 'unknown', builtAt: 'unknown' });
    expect(buildInfo()).toEqual({ version: 'unknown', commit: 'unknown', builtAt: 'unknown' });
  });
});

describe('server-sent events', () => {
  it('formats a message as one event with single-line JSON', () => {
    expect(sseMessage('status', { a: 'x\ny' })).toBe('event: status\ndata: {"a":"x\\ny"}\n\n');
  });
  it('sends a first event at once and stops when the client leaves', async () => {
    const abort = new AbortController();
    const produce = vi.fn(async () => [1]);
    const reader = sseStream('status', produce, 10_000, abort.signal).getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toBe('event: status\ndata: [1]\n\n');
    abort.abort();
    expect((await reader.read()).done).toBe(true);
    expect(produce).toHaveBeenCalledTimes(1);
  });
  it('sends a ping instead of failing when producing throws', async () => {
    const abort = new AbortController();
    const reader = sseStream('status', async () => { throw new Error('x'); }, 10_000, abort.signal).getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe(': ping\n\n');
    abort.abort();
  });
});
