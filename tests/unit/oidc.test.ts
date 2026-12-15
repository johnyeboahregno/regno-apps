// Sign in with Regno: the OpenID Connect client (copied from familychat, regno-chats #26) with regno-oidc (https://auth.regno.ai).
// A fake issuer (its own RSA key, discovery, JWKS and token endpoint) stands in for auth.regno.ai; no network.
import { describe, it, expect } from 'vitest';
import { createHash, generateKeyPairSync, sign as rsaSign, type KeyObject } from 'node:crypto';
import { loadOidcConfig, createOidcClient, OidcError, type OidcConfig } from '../../src/lib/server/oidc.ts';

const ISSUER = 'https://auth.regno.ai';
const cfg: OidcConfig = {
  issuer: ISSUER,
  clientId: 'apps',
  clientSecret: 's3cret-value',
  redirectUri: 'https://apps.regno.ai/login/regno/callback'
};
const KEY = Buffer.alloc(32, 7);

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
function makeKey(kid: string) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}
function idToken(privateKey: KeyObject, claims: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', kid: 'k1' }) {
  const data = `${b64(header)}.${b64(claims)}`;
  return `${data}.${rsaSign('sha256', Buffer.from(data), privateKey).toString('base64url')}`;
}

/** A fake auth.regno.ai. `claims` decides what the next ID token says; `seen` records the token request. */
function fakeIssuer(opts: { signer?: KeyObject; header?: Record<string, unknown>; discoveryIssuer?: string } = {}) {
  const good = makeKey('k1');
  const state = {
    claims: {} as Record<string, unknown>,
    seen: null as null | { auth: string | null; body: URLSearchParams },
    tokenStatus: 200
  };
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
    if (url === `${ISSUER}/.well-known/openid-configuration`) {
      return json({
        issuer: opts.discoveryIssuer ?? ISSUER,
        authorization_endpoint: `${ISSUER}/auth`,
        token_endpoint: `${ISSUER}/token`,
        jwks_uri: `${ISSUER}/jwks`
      });
    }
    if (url === `${ISSUER}/jwks`) return json({ keys: [good.jwk] });
    if (url === `${ISSUER}/token`) {
      const headers = new Headers(init?.headers);
      state.seen = { auth: headers.get('authorization'), body: new URLSearchParams(String(init?.body)) };
      if (state.tokenStatus !== 200) return json({ error: 'invalid_grant' }, state.tokenStatus);
      return json({ access_token: 'at', token_type: 'Bearer', id_token: idToken(opts.signer ?? good.privateKey, state.claims, opts.header) });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, state };
}

const NOW = 1_800_000_000_000;
const validClaims = (nonce: string) => ({
  iss: ISSUER, aud: 'apps', sub: 'user-1', email: 'john@regno.ai', email_verified: true,
  nonce, iat: NOW / 1000 - 5, exp: NOW / 1000 + 3600
});

/** Starts a sign-in and returns what the browser would bring back to the callback. */
async function begin(client: ReturnType<typeof createOidcClient>) {
  const { url, cookie } = await client.start();
  const u = new URL(url);
  return { u, cookie, state: u.searchParams.get('state')!, nonce: u.searchParams.get('nonce')! };
}
const callback = (state: string, extra: Record<string, string> = {}) => new URLSearchParams({ code: 'the-code', state, ...extra });

describe('loadOidcConfig', () => {
  const env = { OIDC_ISSUER: ISSUER, OIDC_CLIENT_ID: 'apps', OIDC_CLIENT_SECRET: 'x', ORIGIN: 'https://apps.regno.ai' };
  it('builds the config, with the callback on this site', () => {
    expect(loadOidcConfig(env)).toEqual({ ...cfg, clientSecret: 'x' });
  });
  it('is off (null) when anything is missing, so the button is not shown', () => {
    for (const k of Object.keys(env)) expect(loadOidcConfig({ ...env, [k]: '' })).toBeNull();
  });
  it('refuses a plain-http issuer except localhost', () => {
    expect(loadOidcConfig({ ...env, OIDC_ISSUER: 'http://auth.regno.ai' })).toBeNull();
    expect(loadOidcConfig({ ...env, OIDC_ISSUER: 'http://localhost:3120' })?.issuer).toBe('http://localhost:3120');
  });
});

describe('start', () => {
  it('sends the browser to auth.regno.ai with PKCE S256, state and nonce, and keeps them in a signed cookie', async () => {
    const { fetchImpl } = fakeIssuer();
    const client = createOidcClient(cfg, KEY, { fetch: fetchImpl, now: () => NOW });
    const { u, cookie, state, nonce } = await begin(client);
    expect(`${u.origin}${u.pathname}`).toBe(`${ISSUER}/auth`);
    expect(u.searchParams.get('response_type')).toBe('code');
    expect(u.searchParams.get('client_id')).toBe('apps');
    expect(u.searchParams.get('redirect_uri')).toBe(cfg.redirectUri);
    expect(u.searchParams.get('scope')).toBe('openid email');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(state.length).toBeGreaterThanOrEqual(32);
    expect(nonce.length).toBeGreaterThanOrEqual(32);
    expect(cookie).not.toContain(state); // signed and opaque enough: the verifier is not in the URL
    const again = await begin(client);
    expect(again.state).not.toBe(state);
  });
});

describe('finish', () => {
  it('exchanges the code with the verifier and Basic auth, checks the ID token, and returns the person', async () => {
    const { fetchImpl, state: issuer } = fakeIssuer();
    const client = createOidcClient(cfg, KEY, { fetch: fetchImpl, now: () => NOW });
    const { u, cookie, state, nonce } = await begin(client);
    issuer.claims = validClaims(nonce);
    const who = await client.finish(callback(state), cookie);
    expect(who).toEqual({ sub: 'user-1', email: 'john@regno.ai' });
    expect(issuer.seen!.auth).toBe(`Basic ${Buffer.from('apps:s3cret-value').toString('base64')}`);
    expect(issuer.seen!.body.get('grant_type')).toBe('authorization_code');
    expect(issuer.seen!.body.get('code')).toBe('the-code');
    expect(issuer.seen!.body.get('redirect_uri')).toBe(cfg.redirectUri);
    const verifier = issuer.seen!.body.get('code_verifier')!;
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(u.searchParams.get('code_challenge'));
  });

  async function refused(mutate: (c: Record<string, unknown>) => void, opts: Parameters<typeof fakeIssuer>[0] = {}) {
    const { fetchImpl, state: issuer } = fakeIssuer(opts);
    const client = createOidcClient(cfg, KEY, { fetch: fetchImpl, now: () => NOW });
    const { cookie, state, nonce } = await begin(client);
    issuer.claims = validClaims(nonce);
    mutate(issuer.claims);
    return client.finish(callback(state), cookie);
  }

  it('refuses an ID token with the wrong issuer, audience or nonce, expired, or without a verified email', async () => {
    await expect(refused((c) => { c.iss = 'https://evil.example'; })).rejects.toThrow(OidcError);
    await expect(refused((c) => { c.aud = 'another-app'; })).rejects.toThrow(OidcError);
    await expect(refused((c) => { c.aud = ['apps', 'other']; c.azp = 'other'; })).rejects.toThrow(OidcError);
    await expect(refused((c) => { c.nonce = 'replayed'; })).rejects.toThrow(OidcError);
    await expect(refused((c) => { c.exp = NOW / 1000 - 120; })).rejects.toThrow(OidcError);
    await expect(refused((c) => { c.email_verified = false; })).rejects.toThrow(OidcError);
    await expect(refused((c) => { delete c.email; })).rejects.toThrow(OidcError);
  });

  it('refuses a token signed by another key, or not signed with RS256', async () => {
    await expect(refused(() => {}, { signer: makeKey('k1').privateKey })).rejects.toThrow(OidcError);
    await expect(refused(() => {}, { header: { alg: 'none', kid: 'k1' } })).rejects.toThrow(OidcError);
    await expect(refused(() => {}, { header: { alg: 'HS256', kid: 'k1' } })).rejects.toThrow(OidcError);
    await expect(refused(() => {}, { header: { alg: 'RS256', kid: 'unknown' } })).rejects.toThrow(OidcError);
  });

  it('refuses a discovery document for another issuer', async () => {
    const { fetchImpl } = fakeIssuer({ discoveryIssuer: 'https://evil.example' });
    const client = createOidcClient(cfg, KEY, { fetch: fetchImpl, now: () => NOW });
    await expect(client.start()).rejects.toThrow(OidcError);
  });

  it('refuses a callback whose state or cookie does not match, a tampered or expired cookie, and a failed exchange', async () => {
    const { fetchImpl, state: issuer } = fakeIssuer();
    let now = NOW;
    const client = createOidcClient(cfg, KEY, { fetch: fetchImpl, now: () => now });
    const { cookie, state, nonce } = await begin(client);
    issuer.claims = validClaims(nonce);
    await expect(client.finish(callback('other-state'), cookie)).rejects.toThrow(OidcError);
    await expect(client.finish(callback(state), undefined)).rejects.toThrow(OidcError);
    await expect(client.finish(callback(state), cookie.slice(0, -2) + 'xx')).rejects.toThrow(OidcError);
    const otherKey = createOidcClient(cfg, Buffer.alloc(32, 9), { fetch: fetchImpl, now: () => NOW });
    await expect(otherKey.finish(callback(state), cookie)).rejects.toThrow(OidcError);
    issuer.tokenStatus = 400;
    await expect(client.finish(callback(state), cookie)).rejects.toThrow(OidcError);
    issuer.tokenStatus = 200;
    now = NOW + 11 * 60_000; // the cookie lasts 10 minutes
    await expect(client.finish(callback(state), cookie)).rejects.toThrow(OidcError);
  });

  it('turns "no access" from auth.regno.ai into a clear reason, without exchanging anything', async () => {
    const { fetchImpl, state: issuer } = fakeIssuer();
    const client = createOidcClient(cfg, KEY, { fetch: fetchImpl, now: () => NOW });
    const { cookie, state } = await begin(client);
    const err = await client.finish(new URLSearchParams({ error: 'access_denied', state }), cookie).catch((e) => e);
    expect(err).toBeInstanceOf(OidcError);
    expect(err.reason).toBe('denied');
    expect(issuer.seen).toBeNull();
  });
});
