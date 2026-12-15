// Sign in with Regno: apps.regno.ai as an OpenID Connect client of regno-oidc (https://auth.regno.ai, regno-ai #347).
// Copied unchanged from familychat (regno-platform/regno-chats src/lib/server/oidc.ts, #26) so both apps sign in the same way.
// Authorization code flow with PKCE (S256). State, nonce and the PKCE verifier live in a short-lived cookie signed with
// the session key, so nothing is stored on the server. The ID token is checked here before anyone is signed in: RS256
// signature against the issuer's published keys, issuer, audience, expiry, nonce and a verified email. Who may use
// the app is decided by regno-oidc (an invite-only app there). No dependencies beyond node:crypto.
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify, type JsonWebKey } from 'node:crypto';

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

type Env = Record<string, string | undefined>;
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Null (the button is not shown) unless issuer, client and this site's address are all set and sane. */
export function loadOidcConfig(env: Env): OidcConfig | null {
  const issuer = (env.OIDC_ISSUER ?? '').replace(/\/+$/, '');
  const clientId = env.OIDC_CLIENT_ID ?? '';
  const clientSecret = env.OIDC_CLIENT_SECRET ?? '';
  const origin = (env.ORIGIN ?? '').replace(/\/+$/, '');
  if (!issuer || !clientId || !clientSecret || !origin) return null;
  try {
    const u = new URL(issuer);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.has(u.hostname))) return null;
    new URL(origin);
  } catch {
    return null;
  }
  return { issuer, clientId, clientSecret, redirectUri: `${origin}/login/regno/callback` };
}

/** Why a sign-in failed, as a short code the sign-in page turns into a sentence. */
export type OidcReason = 'denied' | 'expired' | 'failed';
export class OidcError extends Error {
  constructor(readonly reason: OidcReason, message: string) {
    super(message);
  }
}

interface Discovery { issuer: string; authorization_endpoint: string; token_endpoint: string; jwks_uri: string }
interface Pending { state: string; nonce: string; verifier: string; exp: number }

const COOKIE_MS = 10 * 60_000;
const SKEW_S = 60;
const rand = () => randomBytes(32).toString('base64url');
const sameText = (a: string, b: string) => {
  const x = createHash('sha256').update(a).digest();
  const y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
};

export function createOidcClient(cfg: OidcConfig, sessionKey: Buffer, opts: { fetch?: typeof fetch; now?: () => number } = {}) {
  const fetchImpl = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  // A key of its own, derived from the session key: a sign-in cookie can never pass as a session.
  const cookieKey = createHmac('sha256', sessionKey).update('regno-oidc pending sign-in').digest();
  const mac = (data: string) => createHmac('sha256', cookieKey).update(data).digest('base64url');

  let discovery: { value: Discovery; at: number } | null = null;
  let jwks: { keys: JsonWebKey[]; at: number } | null = null;

  async function getJson(url: string): Promise<any> {
    const res = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new OidcError('failed', `${url} answered ${res.status}`);
    return res.json();
  }

  /** Same origin as the issuer, so a tampered discovery document cannot send codes or secrets elsewhere. */
  const onIssuer = (u: unknown) => typeof u === 'string' && (() => { try { return new URL(u).origin === new URL(cfg.issuer).origin; } catch { return false; } })();

  async function getDiscovery(): Promise<Discovery> {
    if (discovery && now() - discovery.at < 60 * 60_000) return discovery.value;
    const d = await getJson(`${cfg.issuer}/.well-known/openid-configuration`);
    if (d.issuer !== cfg.issuer || !onIssuer(d.authorization_endpoint) || !onIssuer(d.token_endpoint) || !onIssuer(d.jwks_uri)) {
      throw new OidcError('failed', 'The sign-in service described a different issuer');
    }
    discovery = { value: d, at: now() };
    return d;
  }

  /** The signing key by id; the key set is fetched again once when an unknown id appears (key rotation). */
  async function getKey(kid: string): Promise<JsonWebKey> {
    for (const fresh of [false, true]) {
      if (fresh || !jwks || now() - jwks.at > 10 * 60_000) {
        const d = await getDiscovery();
        const body = await getJson(d.jwks_uri);
        jwks = { keys: Array.isArray(body.keys) ? body.keys : [], at: now() };
      }
      const key = jwks.keys.find((k) => k.kid === kid && k.kty === 'RSA');
      if (key) return key;
    }
    throw new OidcError('failed', 'The ID token was signed with an unknown key');
  }

  async function checkIdToken(token: unknown, nonce: string): Promise<{ sub: string; email: string }> {
    if (typeof token !== 'string') throw new OidcError('failed', 'No ID token');
    const parts = token.split('.');
    if (parts.length !== 3) throw new OidcError('failed', 'Malformed ID token');
    let header: any, claims: any;
    try {
      header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch {
      throw new OidcError('failed', 'Malformed ID token');
    }
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new OidcError('failed', 'The ID token is not signed with RS256');
    const key = createPublicKey({ key: await getKey(header.kid), format: 'jwk' });
    const signed = verify('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
    if (!signed) throw new OidcError('failed', 'The ID token signature is wrong');

    const t = now() / 1000;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== cfg.issuer) throw new OidcError('failed', 'The ID token is from another issuer');
    if (!aud.includes(cfg.clientId)) throw new OidcError('failed', 'The ID token is for another app');
    if (aud.length > 1 && claims.azp !== cfg.clientId) throw new OidcError('failed', 'The ID token is for another app');
    if (typeof claims.exp !== 'number' || claims.exp < t - SKEW_S) throw new OidcError('expired', 'The ID token has expired');
    if (typeof claims.iat === 'number' && claims.iat > t + SKEW_S) throw new OidcError('failed', 'The ID token is from the future');
    if (typeof claims.nonce !== 'string' || !sameText(claims.nonce, nonce)) throw new OidcError('failed', 'The ID token does not belong to this sign-in');
    if (claims.email_verified !== true || typeof claims.email !== 'string' || !claims.email) throw new OidcError('failed', 'The account has no verified email');
    if (typeof claims.sub !== 'string' || !claims.sub) throw new OidcError('failed', 'The ID token names nobody');
    return { sub: claims.sub, email: claims.email.toLowerCase() };
  }

  function readCookie(cookie: string | undefined): Pending {
    const [body, sig] = (cookie ?? '').split('.');
    if (!body || !sig || !sameText(sig, mac(body))) throw new OidcError('expired', 'This sign-in was started in another browser or has expired');
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Pending;
    if (typeof p.exp !== 'number' || p.exp < now()) throw new OidcError('expired', 'This sign-in took too long');
    return p;
  }

  return {
    cookieMaxAgeSeconds: COOKIE_MS / 1000,

    /** Where to send the browser, and the cookie that must come back with it. */
    async start(): Promise<{ url: string; cookie: string }> {
      const d = await getDiscovery();
      const pending: Pending = { state: rand(), nonce: rand(), verifier: rand(), exp: now() + COOKIE_MS };
      const url = new URL(d.authorization_endpoint);
      url.search = new URLSearchParams({
        response_type: 'code',
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        scope: 'openid email',
        state: pending.state,
        nonce: pending.nonce,
        code_challenge: createHash('sha256').update(pending.verifier).digest('base64url'),
        code_challenge_method: 'S256'
      }).toString();
      const body = Buffer.from(JSON.stringify(pending)).toString('base64url');
      return { url: url.href, cookie: `${body}.${mac(body)}` };
    },

    /** Checks the callback against the cookie, exchanges the code and checks the ID token. Throws OidcError. */
    async finish(query: URLSearchParams, cookie: string | undefined): Promise<{ sub: string; email: string }> {
      const pending = readCookie(cookie);
      const state = query.get('state') ?? '';
      if (!state || !sameText(state, pending.state)) throw new OidcError('expired', 'This sign-in does not match the one this browser started');
      const error = query.get('error');
      if (error) throw new OidcError(error === 'access_denied' ? 'denied' : 'failed', `The sign-in service said: ${error}`);
      const code = query.get('code');
      if (!code) throw new OidcError('failed', 'No code came back');

      const d = await getDiscovery();
      const basic = Buffer.from(`${encodeURIComponent(cfg.clientId)}:${encodeURIComponent(cfg.clientSecret)}`).toString('base64');
      const res = await fetchImpl(d.token_endpoint, {
        method: 'POST',
        headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: cfg.redirectUri, code_verifier: pending.verifier }).toString(),
        signal: AbortSignal.timeout(10_000)
      });
      if (!res.ok) throw new OidcError('failed', `The code exchange failed (${res.status})`);
      const tokens = (await res.json()) as { id_token?: unknown };
      return checkIdToken(tokens.id_token, pending.nonce);
    }
  };
}

export type OidcClient = ReturnType<typeof createOidcClient>;
