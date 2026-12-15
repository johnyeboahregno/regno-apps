import { buildInfo } from '#lib/build.ts';
import { apps } from '#lib/server/probe.ts';

// Everything here is shown only. Being signed in at all means auth.regno.ai let this account into `apps`
// (docs/adr/0004-sign-in-with-regno.md); which other apps the account may open is decided by each app, not here.
export const load = ({ locals }) => ({
  apps,
  user: locals.user,
  build: buildInfo(__BUILD_VERSION__, __BUILD_COMMIT__, __BUILD_TIME__)
});
