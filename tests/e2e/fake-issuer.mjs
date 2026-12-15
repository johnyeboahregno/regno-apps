// A stand-in for auth.regno.ai in the browser tests: discovery, keys, authorize (auto-approves, or refuses once after
// POST /test/deny), token (checks Basic auth, the redirect URI and the PKCE verifier, then signs an RS256 ID token) and
// end_session (back to the registered post-logout URI). Only what the app's client uses. Never used outside tests.
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.env.ISSUER_PORT ?? 4185);
const ISSUER = `http://127.0.0.1:${PORT}`;
const APP = process.env.APP_ORIGIN ?? 'http://127.0.0.1:4183';
const CLIENT = { id: 'apps', secret: 'test-client-secret', redirect: `${APP}/login/regno/callback`, logout: `${APP}/signed-out` };
const EMAIL = 'john@regno.ai';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
const codes = new Map();
let denyNext = false;
const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');

function idToken(nonce) {
  const now = Math.floor(Date.now() / 1000);
  const data = `${b64({ alg: 'RS256', kid: jwk.kid, typ: 'JWT' })}.${b64({ iss: ISSUER, aud: CLIENT.id, sub: 'user-john', email: EMAIL, email_verified: true, nonce, iat: now, exp: now + 3600 })}`;
  return `${data}.${sign('sha256', Buffer.from(data), privateKey).toString('base64url')}`;
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'cache-control': 'no-store', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};
const json = (res, body, status = 200) => send(res, status, body, { 'content-type': 'application/json' });
const readBody = (req) => new Promise((resolve) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => resolve(b)); });

createServer(async (req, res) => {
  const url = new URL(req.url, ISSUER);
  const q = url.searchParams;
  switch (`${req.method} ${url.pathname}`) {
    case 'GET /healthz': return send(res, 200, 'ok');
    case 'GET /.well-known/openid-configuration':
      return json(res, { issuer: ISSUER, authorization_endpoint: `${ISSUER}/auth`, token_endpoint: `${ISSUER}/token`, jwks_uri: `${ISSUER}/jwks`, end_session_endpoint: `${ISSUER}/session/end` });
    case 'GET /jwks': return json(res, { keys: [jwk] });
    case 'POST /test/deny': denyNext = true; return send(res, 204, '');
    case 'GET /auth': {
      if (q.get('client_id') !== CLIENT.id || q.get('redirect_uri') !== CLIENT.redirect || q.get('response_type') !== 'code'
        || q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge') || !q.get('state') || !q.get('nonce')) return send(res, 400, 'bad authorization request');
      const back = new URL(CLIENT.redirect);
      back.searchParams.set('state', q.get('state'));
      if (denyNext) { denyNext = false; back.searchParams.set('error', 'access_denied'); }
      else {
        const code = randomBytes(16).toString('hex');
        codes.set(code, { nonce: q.get('nonce'), challenge: q.get('code_challenge') });
        back.searchParams.set('code', code);
      }
      return send(res, 302, '', { location: back.href });
    }
    case 'POST /token': {
      const basic = `Basic ${Buffer.from(`${CLIENT.id}:${CLIENT.secret}`).toString('base64')}`;
      if (req.headers.authorization !== basic) return json(res, { error: 'invalid_client' }, 401);
      const body = new URLSearchParams(await readBody(req));
      const grant = codes.get(body.get('code') ?? '');
      codes.delete(body.get('code') ?? '');
      const verifier = body.get('code_verifier') ?? '';
      if (!grant || body.get('redirect_uri') !== CLIENT.redirect || createHash('sha256').update(verifier).digest('base64url') !== grant.challenge) {
        return json(res, { error: 'invalid_grant' }, 400);
      }
      return json(res, { access_token: 'test', token_type: 'Bearer', id_token: idToken(grant.nonce) });
    }
    case 'GET /session/end':
      if (q.get('client_id') !== CLIENT.id || q.get('post_logout_redirect_uri') !== CLIENT.logout) return send(res, 400, 'bad logout request');
      return send(res, 302, '', { location: CLIENT.logout });
    default: return send(res, 404, 'not found');
  }
}).listen(PORT, '127.0.0.1');
