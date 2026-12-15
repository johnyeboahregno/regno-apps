// The one shared probe of every app, used by the dashboard's page load and its event stream.
import raw from '#lib/apps.json';
import { parseApps } from '#lib/apps.ts';
import { cachedProbe, probeAll } from '#lib/status.ts';

export const apps = parseApps(raw);
export const getStatuses = cachedProbe(() => probeAll(apps));
