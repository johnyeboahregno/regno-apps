// Security headers on every response. Sign-in itself is not here: Traefik asks the Mothership before a request reaches this app.
import type { Handle } from '@sveltejs/kit/hooks';

const HEADERS: Record<string, string> = {
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
  'cross-origin-opener-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=31536000'
};

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
  // Who is signed in is in the page, so never share a copy between people.
  if (!response.headers.has('cache-control')) response.headers.set('cache-control', 'no-store');
  return response;
};
