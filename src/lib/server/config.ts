// Sign in with Regno settings (#17, ADR 0004), from the Kubernetes Secrets regno-apps-oidc and regno-apps-session.
// Missing or unusable settings fail closed: every page answers 503 "Sign-in is not set up yet".
import { env } from 'node:process';
import { createOidcClient, loadOidcConfig } from './oidc.ts';
import { sessionKey } from './auth.ts';
import { progressToken } from './progress-token.ts';

export const oidcConfig = loadOidcConfig(env);
export const key = (() => {
  try { return sessionKey(env.SESSION_SECRET ?? ''); } catch { return null; }
})();
export const oidc = oidcConfig && key ? createOidcClient(oidcConfig, key) : null;
if (!oidc) console.error('Sign-in is not configured (OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, ORIGIN, SESSION_SECRET): every page will answer 503.');

/** This site's own address, as auth.regno.ai knows it. */
export const ORIGIN = (env.ORIGIN ?? '').replace(/\/+$/, '');
/** Local http testing only: cookies without Secure and without the __Host- prefix (which needs https). */
export const INSECURE = env.COOKIE_INSECURE === '1';
export const SESSION_COOKIE = INSECURE ? 'regno_apps' : '__Host-regno_apps';
export const OIDC_COOKIE = INSECURE ? 'regno_apps_signin' : '__Host-regno_apps_signin';
/** How long a sign-in lasts here. Removing someone at auth.regno.ai takes effect when it ends. */
export const SESSION_SECONDS = Number(env.SESSION_HOURS || 8) * 3600;
/** The /anchor progress push token (Secret regno-apps-progress, ADR 0006). Null: pushing is off and the endpoint answers 404. */
export const PROGRESS_TOKEN = progressToken(env.PROGRESS_TOKEN);
