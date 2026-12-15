// Recently opened apps, remembered in this browser only (localStorage). Nothing is sent to a server.

export const RECENT_KEY = 'regno-recent-apps';
export const RECENT_MAX = 6;

export interface Recent {
  name: string;
  /** Epoch milliseconds of the last open. */
  at: number;
}

/** Reads the stored list defensively: anything that is not a well-formed entry is dropped. Newest first. */
export function parseRecent(stored: string | null | undefined): Recent[] {
  if (!stored) return [];
  let raw: unknown;
  try { raw = JSON.parse(stored); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  const out: Recent[] = [];
  for (const e of raw) {
    const r = (e ?? {}) as Record<string, unknown>;
    if (typeof r.name === 'string' && r.name && typeof r.at === 'number' && Number.isFinite(r.at)) out.push({ name: r.name, at: r.at });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, RECENT_MAX);
}

/** The list after opening `name` now: it moves to the front, with no duplicate, capped at RECENT_MAX. */
export function recordOpen(list: Recent[], name: string, at: number): Recent[] {
  return [{ name, at }, ...list.filter((r) => r.name !== name)].slice(0, RECENT_MAX);
}

/** Keeps only entries that are still in the app list, so a removed app never shows up. */
export const onlyKnown = (list: Recent[], known: string[]): Recent[] => list.filter((r) => known.includes(r.name));

/** "just now", "5 min ago", "3 h ago", "2 d ago". */
export function ago(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
