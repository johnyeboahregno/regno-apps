// POST /logout: clears this app's session and answers { next }: auth.regno.ai's sign-out, which ends the Regno session on this
// browser and returns to /signed-out. (Only clearing the app's session would sign the person straight back in.) A POST from
// another site is refused in hooks.server.ts.
import { json } from '@sveltejs/kit';
import { endSessionUrl } from '#lib/server/auth.ts';
import { INSECURE, ORIGIN, oidcConfig, SESSION_COOKIE } from '#lib/server/config.ts';

export const POST = ({ cookies }) => {
  cookies.delete(SESSION_COOKIE, { path: '/', secure: !INSECURE });
  if (!oidcConfig) return json({ error: 'Sign-in is not set up yet.' }, { status: 503 });
  return json({ next: endSessionUrl(oidcConfig.issuer, oidcConfig.clientId, ORIGIN) }, { headers: { 'cache-control': 'no-store' } });
};
