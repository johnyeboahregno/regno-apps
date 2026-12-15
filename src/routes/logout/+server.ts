// POST /logout: the first half of "Sign out" (see $lib/gate.ts). Clears this host's gate cookie and answers { next }, the
// Mothership's sign-out, which the page then goes to. Not a GET, and refused when the request is from another site.
import { env } from 'node:process';
import { loadGateConfig, signOut } from '#lib/gate.ts';

const config = loadGateConfig(env);

export const POST = ({ request }) => signOut(config, request.headers);
