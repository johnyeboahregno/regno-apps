import raw from '#lib/apps.json';
import { parseApps } from '#lib/apps.ts';

// The signed-in person, from this app's session after a Regno sign-in (hooks.server.ts).
export const load = ({ locals }) => ({ apps: parseApps(raw), user: locals.user });
