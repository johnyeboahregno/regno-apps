import { buildInfo } from '#lib/build.ts';
import { planMissing, ROOMS } from '#lib/server/anchor-data.ts';
import { progress } from '#lib/server/progress-store.ts';

// The Anchor build as levels of the solution (#28). Behind the same Sign in with Regno as every other page (ANC-1). The plan comes from the
// server only, inside this signed-in response (ADR 0006).
export const load = ({ locals }) => ({
  rooms: ROOMS,
  planMissing,
  snapshot: progress.get(),
  user: locals.user,
  build: buildInfo(__BUILD_VERSION__, __BUILD_COMMIT__, __BUILD_TIME__)
});
