// The launcher's side of the Mothership web gate (regno-ai: docs/architecture/web-gate-apps.md, ADR 0002 here).
//
// Traefik asks the Mothership about every request to apps.regno.ai (a forwardAuth middleware, see deploy/k8s/app.yaml) and only
// lets signed-in, allow-listed accounts through, adding `X-Regno-User`. The one path that cannot be behind that check is
// /_regno/gate/exchange: it is where the Mothership's one-use grant is turned into this host's own cookie. Traefik sends that
// path to this app, and this app forwards it to the Mothership (relayExchange), naming itself the way Caddy would.

/** The cookie the Mothership sets on this host when sign-in starts; it ties the grant to this browser. */
export const GATE_STATE_COOKIE = 'regno_gate_state';

export interface GateConfig {
  /** The Mothership's public address, https://host with no port or path. */
  mothership: string;
  /** This app's host name, as the Mothership knows it (the gate's `X-Regno-Web-Host`). */
  host: string;
  /** This app's name in the Mothership (the gate's `X-Regno-App`). */
  app: string;
}

const HOST = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const STATE = new RegExp(`(?:^|;\\s*)${GATE_STATE_COOKIE}=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:;|$)`);
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

/** The signed-in email as the gate reports it, for display only; null if it is missing or not an email address. */
export function cleanUser(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim();
  return value.length <= 254 && EMAIL.test(value) ? value : null;
}

/** Null (fail closed: the exchange answers 503) unless the Mothership address, host and app name are all usable. */
export function loadGateConfig(env: Record<string, string | undefined>): GateConfig | null {
  let mothership: string;
  try {
    const url = new URL(env.MOTHERSHIP_URL ?? '');
    if (url.protocol !== 'https:' || url.port || url.username || url.password || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) return null;
    if (!HOST.test(url.hostname)) return null;
    mothership = `https://${url.hostname}`;
  } catch {
    return null;
  }
  const host = (env.APP_HOST ?? '').trim().toLowerCase();
  const app = (env.APP_SLUG ?? '').trim();
  return HOST.test(host) && SLUG.test(app) ? { mothership, host, app } : null;
}

/** The Mothership's exchange, with the query (token and destination) exactly as the browser sent it. */
export const exchangeUrl = (cfg: GateConfig, search: string): string => `${cfg.mothership}/api/auth/gate/exchange${search}`;

/**
 * What the Mothership needs to know. The app name and host come from this app's own settings, never from the request, and only
 * the sign-in state cookie is passed on (not the visitor's other cookies).
 */
export function exchangeHeaders(cfg: GateConfig, cookieHeader: string | null | undefined): Headers {
  const headers = new Headers({ 'x-regno-web-host': cfg.host, 'x-regno-app': cfg.app, accept: 'text/html' });
  const state = STATE.exec(cookieHeader ?? '')?.[1];
  if (state) headers.set('cookie', `${GATE_STATE_COOKIE}=${state}`);
  return headers;
}

/** A redirect target that is safe to pass on: a path on this site, or a page on the Mothership. Otherwise null. */
export function safeLocation(location: string | null | undefined, cfg: GateConfig): string | null {
  if (!location || /[\u0000-\u001f\u007f\\]/.test(location)) return null;
  if (location.startsWith('/')) return location.startsWith('//') ? null : location;
  return location.startsWith(`${cfg.mothership}/`) ? location : null;
}

const refuse = (status: number, message: string): Response =>
  new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

/**
 * Forwards the sign-in exchange to the Mothership and passes its answer back: the redirect and the cookies it sets (the host's
 * session cookie, and the removal of the state cookie). Redirects are not followed. A 404 is passed on (unknown host or app);
 * anything else unexpected, or an unreachable Mothership, is a 502 that says nothing about why.
 */
export async function relayExchange(cfg: GateConfig, url: URL, cookieHeader: string | null, fetchImpl: typeof fetch = fetch): Promise<Response> {
  let upstream: Response;
  try {
    upstream = await fetchImpl(exchangeUrl(cfg, url.search), {
      method: 'GET',
      headers: exchangeHeaders(cfg, cookieHeader),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    console.error('sign-in exchange failed:', (error as Error).name);
    return refuse(502, 'Sign-in is unavailable. Try again in a moment.');
  }
  if (upstream.status === 404) return refuse(404, 'Not found');
  const location = safeLocation(upstream.headers.get('location'), cfg);
  if (upstream.status < 300 || upstream.status >= 400 || !location) return refuse(502, 'Sign-in is unavailable. Try again in a moment.');
  const headers = new Headers({ location, 'cache-control': 'no-store' });
  for (const cookie of upstream.headers.getSetCookie()) headers.append('set-cookie', cookie);
  return new Response(null, { status: upstream.status, headers });
}

// ---- Sign out -------------------------------------------------------------------------------------------------------------
// Two halves, because each side can clear only its own cookie: this app clears its host-only `regno_gate` cookie, then sends the
// browser to the Mothership, which ends its own session (regno-ai: GET /api/auth/gate/logout) and returns here. Doing only the
// first half would sign the person straight back in at the next visit; only the second would leave this host's cookie working.

/** Clears this host's gate cookie: the same name and path it was set with, host-only, already expired. */
export const EXPIRED_GATE_COOKIE = 'regno_gate=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax';

/** The Mothership's sign-out for this host. It ends the Mothership session and comes back to the front page. */
export const logoutUrl = (cfg: GateConfig): string => `${cfg.mothership}/api/auth/gate/logout?host=${cfg.host}&to=%2F`;

/**
 * Did this request come from a page on this site? Browsers say so in Sec-Fetch-Site; older ones are checked by Origin, which must be
 * this host exactly. A request with neither is not a browser, so there is nobody to trick.
 */
export function sameOrigin(headers: Headers, cfg: GateConfig): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = headers.get('origin');
  return origin === null ? true : origin === `https://${cfg.host}`;
}

/** POST /logout: clears this host's cookie and says where to send the browser next. Another site cannot make it do either. */
export function signOut(cfg: GateConfig | null, headers: Headers): Response {
  if (!cfg) return refuse(503, 'Sign-out is not set up yet.');
  if (!sameOrigin(headers, cfg)) return refuse(403, 'Forbidden');
  const out = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  out.append('set-cookie', EXPIRED_GATE_COOKIE);
  return new Response(JSON.stringify({ next: logoutUrl(cfg) }), { status: 200, headers: out });
}
