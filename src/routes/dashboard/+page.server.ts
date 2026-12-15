import { cleanUser } from '#lib/gate.ts';
import { buildInfo } from '#lib/build.ts';
import { apps } from '#lib/server/probe.ts';

// Everything here is shown only. Being signed in at all means the Mothership allow-listed this account for `apps`
// (docs/adr/0002-gate-at-traefik.md); which other apps the account may open is decided by each app, not here.
export const load = ({ request }) => ({
  apps,
  user: cleanUser(request.headers.get('x-regno-user')),
  build: buildInfo(__BUILD_VERSION__, __BUILD_COMMIT__, __BUILD_TIME__)
});
