// The launcher's side of the Mothership web gate (regno-apps #2, regno-ai #333). Traefik asks the Mothership about every
// request; the one path that cannot be gated is /_regno/gate/exchange, which this app forwards to the Mothership.
import { describe, expect, it } from 'vitest';
import {
  cleanUser, exchangeHeaders, exchangeUrl, loadGateConfig, logoutUrl, relayExchange, safeLocation, sameOrigin, signOut,
  EXPIRED_GATE_COOKIE, GATE_STATE_COOKIE, type GateConfig
} from '../../src/lib/gate.ts';

const cfg: GateConfig = { mothership: 'https://mothership.regno.ai', host: 'apps.regno.ai', app: 'apps' };
const STATE = '11111111-1111-4111-8111-111111111111';

describe('cleanUser', () => {
  it('returns an email address for display, and nothing for anything else', () => {
    expect(cleanUser('john@regno.ai')).toBe('john@regno.ai');
    expect(cleanUser('  John@Regno.AI ')).toBe('John@Regno.AI');
    for (const bad of [null, undefined, '', 'john', '<script>@x.org', 'a b@x.org', 'x@y', 'a@b.c'.padEnd(300, 'c')]) {
      expect(cleanUser(bad as string | null)).toBeNull();
    }
  });
});

describe('loadGateConfig', () => {
  const env = { MOTHERSHIP_URL: 'https://mothership.regno.ai', APP_HOST: 'apps.regno.ai', APP_SLUG: 'apps' };
  it('reads the Mothership address, this app\'s host and its name', () => {
    expect(loadGateConfig(env)).toEqual(cfg);
    expect(loadGateConfig({ ...env, MOTHERSHIP_URL: 'https://mothership.regno.ai/' })).toEqual(cfg);
  });
  it('fails closed (null) when anything is missing or unusable', () => {
    for (const bad of [
      { ...env, MOTHERSHIP_URL: '' }, { ...env, MOTHERSHIP_URL: 'http://mothership.regno.ai' }, { ...env, MOTHERSHIP_URL: 'https://mothership.regno.ai:8443' },
      { ...env, MOTHERSHIP_URL: 'https://mothership.regno.ai/app' }, { ...env, MOTHERSHIP_URL: 'https://u:p@mothership.regno.ai' },
      { ...env, APP_HOST: '' }, { ...env, APP_HOST: 'apps' }, { ...env, APP_HOST: 'apps.regno.ai:443' },
      { ...env, APP_SLUG: '' }, { ...env, APP_SLUG: 'Apps' }, { ...env, APP_SLUG: '../x' },
    ]) expect(loadGateConfig(bad)).toBeNull();
  });
});

describe('exchangeUrl and exchangeHeaders', () => {
  it('sends the token and destination to the Mothership\'s exchange', () => {
    expect(exchangeUrl(cfg, '?token=abc&to=%2F')).toBe('https://mothership.regno.ai/api/auth/gate/exchange?token=abc&to=%2F');
    expect(exchangeUrl(cfg, '')).toBe('https://mothership.regno.ai/api/auth/gate/exchange');
  });
  it('names this app and host itself, so a visitor cannot choose them, and forwards only the sign-in state cookie', () => {
    const h = exchangeHeaders(cfg, `session=secret; ${GATE_STATE_COOKIE}=${STATE}; other=1`);
    expect(h.get('x-regno-web-host')).toBe('apps.regno.ai');
    expect(h.get('x-regno-app')).toBe('apps');
    expect(h.get('cookie')).toBe(`${GATE_STATE_COOKIE}=${STATE}`);
    expect(h.get('x-regno-architect')).toBeNull();
  });
  it('sends no cookie when there is no valid state cookie', () => {
    for (const cookie of [null, '', 'session=secret', `${GATE_STATE_COOKIE}=not-a-uuid`, `x${GATE_STATE_COOKIE}=${STATE}`]) {
      expect(exchangeHeaders(cfg, cookie).get('cookie')).toBeNull();
    }
  });
});

describe('safeLocation', () => {
  it('allows a path on this site or a page on the Mothership, and nothing else', () => {
    expect(safeLocation('/', cfg)).toBe('/');
    expect(safeLocation('/search?q=1', cfg)).toBe('/search?q=1');
    expect(safeLocation('https://mothership.regno.ai/login?error=app-denied', cfg)).toBe('https://mothership.regno.ai/login?error=app-denied');
    for (const bad of [null, '', '//evil.com/x', '/\\evil.com', 'https://evil.com/', 'https://mothership.regno.ai.evil.com/', 'http://mothership.regno.ai/', 'javascript:alert(1)', '/a\nb']) {
      expect(safeLocation(bad, cfg)).toBeNull();
    }
  });
});

describe('relayExchange', () => {
  const url = new URL('https://apps.regno.ai/_regno/gate/exchange?token=abc&to=%2F');
  const reply = (status: number, headers: [string, string][] = []) => async () => {
    const h = new Headers();
    for (const [k, v] of headers) h.append(k, v);
    return new Response(null, { status, headers: h });
  };

  it('passes the Mothership\'s redirect and its cookies on to the browser, and asks for no redirect-following', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchImpl = (async (u: string, init: RequestInit) => {
      seen = { url: u, init };
      const h = new Headers({ location: '/' });
      h.append('set-cookie', 'regno_gate=jwt; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800');
      h.append('set-cookie', `${GATE_STATE_COOKIE}=; Path=/; Max-Age=0`);
      return new Response(null, { status: 302, headers: h });
    }) as unknown as typeof fetch;
    const response = await relayExchange(cfg, url, `${GATE_STATE_COOKIE}=${STATE}`, fetchImpl);
    expect(seen!.url).toBe('https://mothership.regno.ai/api/auth/gate/exchange?token=abc&to=%2F');
    expect(seen!.init.redirect).toBe('manual');
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.getSetCookie()).toHaveLength(2);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('refuses a redirect that leaves the site and the Mothership', async () => {
    const response = await relayExchange(cfg, url, null, reply(302, [['location', 'https://evil.com/']]) as unknown as typeof fetch);
    expect(response.status).toBe(502);
    expect(response.headers.get('location')).toBeNull();
  });

  it('passes on a 404 (an unknown host or app), and answers 502 for anything else unexpected, or an unreachable Mothership', async () => {
    expect((await relayExchange(cfg, url, null, reply(404) as unknown as typeof fetch)).status).toBe(404);
    expect((await relayExchange(cfg, url, null, reply(200) as unknown as typeof fetch)).status).toBe(502);
    const down = (async () => { throw new Error('connect ECONNREFUSED'); }) as unknown as typeof fetch;
    const response = await relayExchange(cfg, url, null, down);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toMatch(/ECONNREFUSED/);
  });
});

describe('sign out', () => {
  const post = (headers: Record<string, string> = {}) => new Headers(headers);

  it('sends the browser to the Mothership\'s sign-out, naming this host and coming back to the front page', () => {
    expect(logoutUrl(cfg)).toBe('https://mothership.regno.ai/api/auth/gate/logout?host=apps.regno.ai&to=%2F');
  });

  it('clears this host\'s own gate cookie: the same name and path, host-only, already expired', () => {
    expect(EXPIRED_GATE_COOKIE).toBe('regno_gate=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax');
    expect(EXPIRED_GATE_COOKIE).not.toMatch(/domain/i);
  });

  it('accepts a request from this site and refuses one from anywhere else', () => {
    expect(sameOrigin(post({ 'sec-fetch-site': 'same-origin' }), cfg)).toBe(true);
    for (const site of ['cross-site', 'same-site', 'none']) expect(sameOrigin(post({ 'sec-fetch-site': site }), cfg), site).toBe(false);
    // Older browsers: the Origin header, and it must be this host exactly.
    expect(sameOrigin(post({ origin: 'https://apps.regno.ai' }), cfg)).toBe(true);
    for (const origin of ['https://evil.com', 'https://apps.regno.ai.evil.com', 'http://apps.regno.ai', 'null']) expect(sameOrigin(post({ origin }), cfg), origin).toBe(false);
    // Not a browser (no Sec-Fetch headers, no Origin): nothing to be tricked into.
    expect(sameOrigin(post(), cfg)).toBe(true);
  });

  it('clears the cookie and says where to go next, for a request from this site', async () => {
    const response = signOut(cfg, post({ 'sec-fetch-site': 'same-origin' }));
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([EXPIRED_GATE_COOKIE]);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ next: logoutUrl(cfg) });
  });

  it('does nothing for a request from another site: no cookie cleared, nowhere to go', async () => {
    const response = signOut(cfg, post({ 'sec-fetch-site': 'cross-site' }));
    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await response.text()).not.toContain('mothership');
  });

  it('fails closed (503) when the Mothership is not configured', () => {
    const response = signOut(null, post({ 'sec-fetch-site': 'same-origin' }));
    expect(response.status).toBe(503);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
