// apps.regno.ai's side of Sign in with Regno (#17, ADR 0004). Who may open the app is decided by auth.regno.ai (regno-oidc,
// where `apps` is an invite-only app). After a checked sign-in (oidc.ts) the app keeps its own session: a host-only cookie with
// the person's subject and email, signed with a key derived from SESSION_SECRET, for SESSION_SECONDS. Removing someone in
// regno-oidc takes effect when that session ends or they sign out.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export interface Person { sub: string; email: string }
export interface Session extends Person { exp: number }

/** The signing key. A key of its own (derived), so nothing else signed with the secret can pass as a session. */
export function sessionKey(secret: string): Buffer {
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
  return createHmac('sha256', secret).update('regno-apps session v1').digest();
}

const mac = (key: Buffer, data: string) => createHmac('sha256', key).update(data).digest('base64url');
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export function makeSession(key: Buffer, person: Person, seconds: number, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ sub: person.sub, email: person.email, exp: Math.floor(now / 1000) + seconds })).toString('base64url');
  return `${body}.${mac(key, body)}`;
}

/** The session, or null when the cookie is missing, changed, signed with another key or expired. */
export function readSession(key: Buffer, value: string | undefined, now = Date.now()): Session | null {
  const parts = (value ?? '').split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1] || !same(parts[1], mac(key, parts[0]))) return null;
  try {
    const s = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as Session;
    if (typeof s.sub !== 'string' || !s.sub || typeof s.email !== 'string' || !s.email || typeof s.exp !== 'number') return null;
    return s.exp > now / 1000 ? { sub: s.sub, email: s.email, exp: s.exp } : null;
  } catch {
    return null;
  }
}

/**
 * Reachable without a session: the health check, the holding page (shown while the app is down, and prerendered at build time),
 * the two sign-in steps, the signed-out page and Sign out itself. Each of these copes with missing sign-in settings on its own.
 * Also the /anchor progress push endpoint, which is for a machine, not a person: it checks its own bearer token and answers 404
 * when no token is configured (ADR 0006).
 */
export const PUBLIC_PATHS = new Set([
  '/healthz', '/holding', '/login/regno', '/login/regno/callback', '/signed-out', '/logout', '/anchor/api/progress'
]);

/**
 * What a request gets. With a session, or on a public path: through. Without one, a page visit is sent to sign in, and
 * anything else (the page's own requests, event streams, form posts) gets 401: a redirect there would only confuse it.
 */
export function decide(path: string, method: string, headers: Headers, signedIn: boolean): 'pass' | 'sign-in' | 'deny' {
  if (signedIn || PUBLIC_PATHS.has(path)) return 'pass';
  const m = method.toUpperCase();
  const page = (m === 'GET' || m === 'HEAD')
    && (headers.get('sec-fetch-mode') === 'navigate' || (headers.get('accept') ?? '').includes('text/html'));
  return page ? 'sign-in' : 'deny';
}

/**
 * Did a state-changing request come from a page on this site? Browsers say so in Sec-Fetch-Site; older ones are checked by
 * Origin, which must be this site exactly. A request with neither is not a browser, so there is nobody to trick.
 */
export function isSameOrigin(headers: Headers, origin: string): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const o = headers.get('origin');
  return o === null ? true : o === origin;
}

/** Signing out of Regno on this browser (regno-oidc RP-initiated logout), coming back to the registered signed-out page. */
export function endSessionUrl(issuer: string, clientId: string, origin: string): string {
  const url = new URL(`${issuer}/session/end`);
  url.search = new URLSearchParams({ client_id: clientId, post_logout_redirect_uri: `${origin}/signed-out` }).toString();
  return url.href;
}
