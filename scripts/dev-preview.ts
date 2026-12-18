// npm run dev:preview (#26): regno-apps with live reload behind preview.regno.ai, started by `regno preview` (the /preview command
// and the eye in code.regno.ai). Signing in to code.regno.ai is the only sign-in: preview.regno.ai is behind the same gate, and
// scripts/preview-sign-in.ts turns the gate's key into an app session. Nothing real is used: this run's own random session
// secret and placeholder Sign in with Regno settings (the app refuses to serve without them; nothing ever contacts them).
//   PREVIEW_PUBLIC_URL   the https address (set by regno preview), PREVIEW_HOST (Docker bridge or loopback), PREVIEW_PORT
//   PREVIEW_KEY_FILE     where the preview key is (default /etc/regno/preview.env)
//   PREVIEW_EMAIL        the email shown as signed in (default owner@preview.invalid)
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { makeSession, sessionKey } from '../src/lib/server/auth.ts';
import { PREVIEW_COOKIE, previewSignIn } from './preview-sign-in.ts';

const port = Number(process.env.PREVIEW_PORT ?? process.env.PORT ?? 5173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PREVIEW_PORT must be a port from 1024 to 65535.');
// Never 0.0.0.0: loopback, or the Docker bridge that Caddy reaches.
const host = process.env.PREVIEW_HOST ?? '127.0.0.1';
if (!/^(127\.0\.0\.1|172\.1[6-9]\.0\.1|172\.2[0-9]\.0\.1|172\.3[01]\.0\.1)$/.test(host)) throw new Error('PREVIEW_HOST must be 127.0.0.1 or a Docker bridge address such as 172.17.0.1.');
if (!process.env.PREVIEW_PUBLIC_URL) throw new Error('dev:preview runs behind preview.regno.ai: start it with /preview (regno preview), which sets PREVIEW_PUBLIC_URL.');
const publicUrl = new URL(process.env.PREVIEW_PUBLIC_URL);
if (publicUrl.protocol !== 'https:') throw new Error('PREVIEW_PUBLIC_URL must be https.');
const keyFile = process.env.PREVIEW_KEY_FILE ?? '/etc/regno/preview.env';
const gateKey = /^PREVIEW_KEY=(.+)$/m.exec(readFileSync(keyFile, 'utf8'))?.[1]?.trim();
if (!gateKey) throw new Error(`No PREVIEW_KEY in ${keyFile}.`);

const secret = randomBytes(32).toString('hex'); // new each run: a session from an earlier run does not work
const email = process.env.PREVIEW_EMAIL || 'owner@preview.invalid';

// What the app reads at start (src/lib/server/config.ts). https, so the cookies keep Secure and the __Host- prefix
// (PREVIEW_COOKIE; tests/unit/preview-sign-in.test.ts checks it is the app's SESSION_COOKIE).
delete process.env.COOKIE_INSECURE;
Object.assign(process.env, {
  ORIGIN: publicUrl.origin,
  SESSION_SECRET: secret,
  OIDC_ISSUER: 'http://localhost:9',
  OIDC_CLIENT_ID: 'apps',
  OIDC_CLIENT_SECRET: 'dev-preview'
});
const SESSION_SECONDS = 8 * 3600;

const server = await createServer({
  server: {
    host, port, strictPort: true,
    allowedHosts: [publicUrl.hostname],
    hmr: { protocol: 'wss', host: publicUrl.hostname, clientPort: 443 }
  },
  plugins: [previewSignIn({
    key: gateKey,
    cookieName: PREVIEW_COOKIE,
    session: () => makeSession(sessionKey(secret), { sub: 'preview-owner', email }, SESSION_SECONDS)
  })]
});
await server.listen();
console.log(`\nregno-apps dev preview on ${host}:${port} (live reload). Open ${publicUrl.origin} or the eye in code.regno.ai: you are signed in through code.regno.ai.\n`);

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  await server.close().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
