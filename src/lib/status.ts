// App health for the dashboard: one probe per app, and a shared cache so many open dashboards cause one probe per app.

import type { App } from '#lib/apps.ts';

export type Health = 'up' | 'down';

export interface AppStatus {
  name: string;
  health: Health;
  /** Round trip in milliseconds, or null when the app could not be reached. */
  ms: number | null;
  /** HTTP status the app answered with, or null when it did not answer. */
  code: number | null;
  /** ISO time of the probe. */
  checkedAt: string;
}

export const PROBE_TIMEOUT_MS = 4000;
export const CACHE_MS = 15_000;

/**
 * Asks an app's address once. Any answer below 500 counts as up: apps behind the Regno sign-in answer an anonymous
 * request with a redirect or a 401/403, and that still means the app is running. A timeout, a network error or a 5xx
 * is down. Redirects are not followed, so a probe never leaves the app's own host.
 */
export async function probeApp(app: App, doFetch: typeof fetch = fetch, now: () => number = Date.now): Promise<AppStatus> {
  const start = now();
  const checkedAt = new Date(start).toISOString();
  try {
    const res = await doFetch(app.url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    const ms = Math.max(0, now() - start);
    // A 3xx under `redirect: manual` can arrive as an opaque response with status 0 in some runtimes; that is still an answer.
    const code = res.status || null;
    return { name: app.name, health: res.status < 500 ? 'up' : 'down', ms, code, checkedAt };
  } catch {
    return { name: app.name, health: 'down', ms: null, code: null, checkedAt };
  }
}

/** Probes every app at once; one slow or failing app never delays or hides the others. */
export const probeAll = (apps: App[], doFetch?: typeof fetch, now?: () => number): Promise<AppStatus[]> =>
  Promise.all(apps.map((a) => probeApp(a, doFetch, now)));

/** Wraps a probe so that calls within `ttl` ms share the previous result (and an in-flight probe). */
export function cachedProbe(run: () => Promise<AppStatus[]>, ttl: number = CACHE_MS, now: () => number = Date.now) {
  let at = -Infinity;
  let value: AppStatus[] | null = null;
  let inflight: Promise<AppStatus[]> | null = null;
  return async (): Promise<AppStatus[]> => {
    if (value && now() - at < ttl) return value;
    inflight ??= run()
      .then((v) => { value = v; at = now(); return v; })
      .finally(() => { inflight = null; });
    return inflight;
  };
}

/** Counts for the summary line. */
export const summarize = (statuses: AppStatus[]) => ({
  up: statuses.filter((s) => s.health === 'up').length,
  down: statuses.filter((s) => s.health === 'down').length
});
