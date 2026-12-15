// Sign in with Regno, step 1: remember state, nonce and the PKCE verifier in a short-lived signed cookie and send the browser
// to auth.regno.ai. (The same flow as familychat, regno-chats #26.)
import { redirect } from '@sveltejs/kit';
import { INSECURE, OIDC_COOKIE, oidc, oidcConfig } from '#lib/server/config.ts';

export const GET = async ({ cookies, locals }) => {
  if (locals.user) redirect(303, '/');
  if (!oidc || !oidcConfig) redirect(303, '/signed-out?reason=failed');
  let started: { url: string; cookie: string };
  try {
    started = await oidc.start();
  } catch (err) {
    console.error(`Sign in with Regno could not start: ${(err as Error).message}`);
    redirect(303, '/signed-out?reason=failed');
  }
  cookies.set(OIDC_COOKIE, started.cookie, { path: '/', httpOnly: true, sameSite: 'lax', secure: !INSECURE, maxAge: oidc.cookieMaxAgeSeconds });
  // Only to the sign-in service itself: SvelteKit refuses any other external address.
  redirect(303, started.url, { external: [new URL(oidcConfig.issuer).origin] });
};
