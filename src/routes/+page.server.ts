import raw from '#lib/apps.json';
import { parseApps } from '#lib/apps.ts';
import { cleanUser } from '#lib/gate.ts';

// Traefik adds X-Regno-User after the Mothership has let the person in (and clears anything a visitor sent). It is only
// shown here: nothing in this app decides anything from it.
export const load = ({ request }) => ({ apps: parseApps(raw), user: cleanUser(request.headers.get('x-regno-user')) });
