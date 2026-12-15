// Every request: sign-in (src/lib/server/auth.ts, ADR 0004) and the security headers. Who may open the app is decided by
// auth.regno.ai; this only checks the app's own session. Static files (/_app, icons) are served before this runs.
import type { Handle } from '@sveltejs/kit/hooks';
import { decide, isSameOrigin, PUBLIC_PATHS, readSession } from '#lib/server/auth.ts';
import { key, oidc, ORIGIN, SESSION_COOKIE } from '#lib/server/config.ts';

const HEADERS: Record<string, string> = {
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000'
};

function withHeaders(response: Response): Response {
  for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
  // Who is signed in is in the page, so never share a copy between people.
  if (!response.headers.has('cache-control')) response.headers.set('cache-control', 'no-store');
  return response;
}

const text = (status: number, body: string, extra: Record<string, string> = {}) =>
  withHeaders(new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...extra } }));

export const handle: Handle = async ({ event, resolve }) => {
  const path = event.url.pathname;
  const method = event.request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && !isSameOrigin(event.request.headers, ORIGIN)) return text(403, 'Forbidden');

  const session = key ? readSession(key, event.cookies.get(SESSION_COOKIE)) : null;
  event.locals.user = session?.email ?? null;
  // Public paths first: they must work while sign-in is not configured (the build prerenders /holding with no settings at all).
  if (PUBLIC_PATHS.has(path)) return withHeaders(await resolve(event));
  if (!oidc || !key) return text(503, 'Sign-in is not set up yet.');

  switch (decide(path, method, event.request.headers, Boolean(session))) {
    case 'sign-in': return withHeaders(new Response(null, { status: 303, headers: { location: '/login/regno', 'cache-control': 'no-store' } }));
    case 'deny': return text(401, 'Sign in first.');
    default: return withHeaders(await resolve(event));
  }
};
