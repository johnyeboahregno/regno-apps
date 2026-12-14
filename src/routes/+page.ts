import raw from '#lib/apps.json';
import { parseApps } from '#lib/apps.ts';

// The list is fixed at build time, so the page is prerendered.
export const prerender = true;

export const load = () => ({ apps: parseApps(raw) });
