// apps.regno.ai signs in through auth.regno.ai (#17, ADR 0004): its own session cookie, what a request without one gets,
// and Sign out. The OpenID Connect client itself is tested in oidc.test.ts.
import { describe, expect, it } from 'vitest';
import { decide, endSessionUrl, isSameOrigin, makeSession, readSession, sessionKey, PUBLIC_PATHS } from '../../src/lib/server/auth.ts';

const key = sessionKey('a-session-secret-that-is-long-enough-1234');
const NOW = 1_800_000_000_000;
const john = { sub: 'user-1', email: 'john@regno.ai' };

describe('session cookie', () => {
  it('round-trips the person and expires on time', () => {
    const value = makeSession(key, john, 3600, NOW);
    expect(readSession(key, value, NOW)).toEqual({ ...john, exp: NOW / 1000 + 3600 });
    expect(readSession(key, value, NOW + 3599_000)).not.toBeNull();
    expect(readSession(key, value, NOW + 3600_000)).toBeNull();
  });

  it('refuses a cookie that was changed, signed with another key, or is not a session at all', () => {
    const value = makeSession(key, john, 3600, NOW);
    const [body, mac] = value.split('.');
    const forged = Buffer.from(JSON.stringify({ ...john, email: 'evil@example.com', exp: NOW / 1000 + 3600 })).toString('base64url');
    for (const bad of [undefined, '', 'x', `${forged}.${mac}`, `${body}.${mac.slice(1)}x`, `${body}`, `${body}.${mac}.x`,
      makeSession(sessionKey('another-secret-that-is-also-long-enough-99'), john, 3600, NOW)]) {
      expect(readSession(key, bad, NOW), String(bad)).toBeNull();
    }
  });

  it('needs a secret of at least 32 characters', () => {
    expect(() => sessionKey('short')).toThrow(/32/);
  });
});

describe('a request without a session', () => {
  const h = (headers: Record<string, string>) => new Headers(headers);
  const page = h({ accept: 'text/html,application/xhtml+xml', 'sec-fetch-mode': 'navigate' });

  it('lets the public paths through: the health check, the holding page, sign-in and the signed-out page', () => {
    for (const path of ['/healthz', '/holding', '/login/regno', '/login/regno/callback', '/signed-out']) {
      expect(PUBLIC_PATHS.has(path)).toBe(true);
      expect(decide(path, 'GET', page, false), path).toBe('pass');
    }
  });

  it('sends a page visit to sign in', () => {
    expect(decide('/', 'GET', page, false)).toBe('sign-in');
    expect(decide('/dashboard', 'GET', h({ accept: 'text/html' }), false)).toBe('sign-in');
  });

  it('answers the app\'s own requests with 401, never a redirect', () => {
    expect(decide('/dashboard/events', 'GET', h({ accept: 'text/event-stream' }), false)).toBe('deny');
    expect(decide('/api/x', 'GET', h({ accept: 'application/json' }), false)).toBe('deny');
    expect(decide('/', 'POST', page, false)).toBe('deny');
    expect(decide('/logout', 'POST', h({}), false)).toBe('pass'); // signing out with no session is harmless
  });

  it('lets everything through with a session', () => {
    expect(decide('/', 'GET', page, true)).toBe('pass');
    expect(decide('/dashboard/events', 'GET', h({ accept: 'text/event-stream' }), true)).toBe('pass');
  });

  it('does not treat a lookalike path as public', () => {
    for (const path of ['/healthz/x', '/login/regno/callback/x', '/signed-out/../dashboard', '/login']) {
      expect(decide(path, 'GET', page, false), path).toBe('sign-in');
    }
  });
});

describe('isSameOrigin', () => {
  const origin = 'https://apps.regno.ai';
  it('accepts this site, refuses every other, and allows a non-browser', () => {
    expect(isSameOrigin(new Headers({ 'sec-fetch-site': 'same-origin' }), origin)).toBe(true);
    for (const site of ['cross-site', 'same-site', 'none']) expect(isSameOrigin(new Headers({ 'sec-fetch-site': site }), origin), site).toBe(false);
    expect(isSameOrigin(new Headers({ origin }), origin)).toBe(true);
    for (const o of ['https://evil.com', 'http://apps.regno.ai', 'null']) expect(isSameOrigin(new Headers({ origin: o }), origin), o).toBe(false);
    expect(isSameOrigin(new Headers(), origin)).toBe(true);
  });
});

describe('endSessionUrl', () => {
  it('signs out of Regno at the issuer and comes back to the signed-out page registered for this app', () => {
    expect(endSessionUrl('https://auth.regno.ai', 'apps', 'https://apps.regno.ai')).toBe(
      'https://auth.regno.ai/session/end?client_id=apps&post_logout_redirect_uri=https%3A%2F%2Fapps.regno.ai%2Fsigned-out'
    );
  });
});
