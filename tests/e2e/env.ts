// Settings shared by playwright.config.ts and the tests: the app and the fake auth.regno.ai (fake-issuer.mjs) on localhost.
import type { BrowserContext } from '@playwright/test';
import { makeSession, sessionKey } from '../../src/lib/server/auth.ts';

export const PORT = 4183;
export const ISSUER_PORT = 4185;
export const ORIGIN = `http://127.0.0.1:${PORT}`;
export const ISSUER = `http://127.0.0.1:${ISSUER_PORT}`;
const SESSION_SECRET = 'e2e-session-secret-not-used-anywhere-else';
/** The /anchor push token for the tests (32+ characters). */
export const PROGRESS_TOKEN = 'e2e-progress-token-not-used-anywhere-else';

export const APP_ENV = {
  HOST: '127.0.0.1', PORT: String(PORT), ORIGIN,
  OIDC_ISSUER: ISSUER, OIDC_CLIENT_ID: 'apps', OIDC_CLIENT_SECRET: 'test-client-secret',
  SESSION_SECRET, COOKIE_INSECURE: '1', // http on localhost: no Secure flag, no __Host- prefix
  PROGRESS_TOKEN
};

/** Signs the browser in directly (a valid app session), for tests about the pages rather than the sign-in. */
export async function signIn(context: BrowserContext, email = 'john@regno.ai'): Promise<void> {
  const value = makeSession(sessionKey(SESSION_SECRET), { sub: 'user-john', email }, 3600);
  await context.addCookies([{ name: 'regno_apps', value, url: ORIGIN, httpOnly: true, sameSite: 'Lax' }]);
}
