// Sign in with Regno, step 2: auth.regno.ai sends the browser back here. The code is exchanged and the ID token checked
// (src/lib/server/oidc.ts); only then does the browser get this app's session. Any failure signs nobody in.
import { redirect } from '@sveltejs/kit';
import { makeSession } from '#lib/server/auth.ts';
import { INSECURE, key, OIDC_COOKIE, oidc, SESSION_COOKIE, SESSION_SECONDS } from '#lib/server/config.ts';
import { OidcError } from '#lib/server/oidc.ts';

export const GET = async ({ url, cookies }) => {
  if (!oidc || !key) redirect(303, '/signed-out?reason=failed');
  const pending = cookies.get(OIDC_COOKIE);
  cookies.delete(OIDC_COOKIE, { path: '/', secure: !INSECURE }); // one use, whatever happens
  let person: { sub: string; email: string };
  try {
    person = await oidc.finish(url.searchParams, pending);
  } catch (err) {
    const reason = err instanceof OidcError ? err.reason : 'failed';
    console.log(`Sign in with Regno refused (${reason}): ${(err as Error).message}`);
    redirect(303, `/signed-out?reason=${reason}`);
  }
  cookies.set(SESSION_COOKIE, makeSession(key, person, SESSION_SECONDS), { path: '/', httpOnly: true, sameSite: 'lax', secure: !INSECURE, maxAge: SESSION_SECONDS });
  redirect(303, '/');
};
