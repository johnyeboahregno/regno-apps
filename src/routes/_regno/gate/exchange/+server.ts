// GET /_regno/gate/exchange: the one path that is not behind the Mothership check. The Mothership sends the browser here with a
// one-use grant; this forwards it to the Mothership, which answers with this host's own session cookie. See $lib/gate.ts.
import { env } from 'node:process';
import { loadGateConfig, relayExchange } from '#lib/gate.ts';

const config = loadGateConfig(env);
if (!config) console.error('Sign-in is not configured (MOTHERSHIP_URL, APP_HOST, APP_SLUG): the sign-in exchange will answer 503.');

export const GET = ({ url, request }) =>
  config
    ? relayExchange(config, url, request.headers.get('cookie'))
    : new Response('Sign-in is not set up yet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
