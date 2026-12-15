// The launcher's data: every Regno app with its icon, link and summary (src/lib/apps.json).

export interface App {
  name: string;
  /** An emoji, or an image: an https URL or a path on this site ("/icons/x.png"). */
  icon: string;
  url: string;
  summary: string;
}

/** True when the icon should be shown as an image rather than as text (an emoji). */
export function isImageIcon(icon: string): boolean {
  return /^https:\/\//.test(icon) || (icon.startsWith('/') && !icon.startsWith('//'));
}

/**
 * Checks the list and returns it sorted by name. Throws on the first bad entry, so a mistake in apps.json fails the
 * tests and the build instead of showing a broken card. Links must be https, so a javascript: or data: URL never
 * reaches an href.
 */
export function parseApps(raw: unknown): App[] {
  if (!Array.isArray(raw)) throw new Error('apps.json must be a list');
  const seen = new Set<string>();
  const apps = raw.map((entry, i) => {
    const e = (entry ?? {}) as Record<string, unknown>;
    for (const key of ['name', 'icon', 'url', 'summary'] as const) {
      if (typeof e[key] !== 'string' || !(e[key] as string).trim()) throw new Error(`app ${i + 1}: "${key}" is missing`);
    }
    const app = { name: (e.name as string).trim(), icon: (e.icon as string).trim(), url: (e.url as string).trim(), summary: (e.summary as string).trim() };
    let url: URL;
    try { url = new URL(app.url); } catch { throw new Error(`${app.name}: "${app.url}" is not a link`); }
    if (url.protocol !== 'https:') throw new Error(`${app.name}: links must start with https://`);
    if (/^(https?:|\/\/)/i.test(app.icon) && !isImageIcon(app.icon)) throw new Error(`${app.name}: icon images must be https or a path on this site`);
    const key = app.name.toLowerCase();
    if (seen.has(key)) throw new Error(`${app.name}: listed twice`);
    seen.add(key);
    return app;
  });
  return apps.sort((a, b) => a.name.localeCompare(b.name));
}

/** Apps whose name, summary or host contain every word of the search, ignoring case. */
export function filterApps(apps: App[], query: string): App[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return apps;
  return apps.filter((a) => {
    const text = `${a.name} ${a.summary} ${new URL(a.url).host}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export type Theme = 'dark' | 'light';
export const THEME_KEY = 'regno-theme';
/** The stored theme, or dark (the Regno default) when nothing valid is stored. */
export const readTheme = (stored: string | null | undefined): Theme => (stored === 'light' ? 'light' : 'dark');
/** The Regno mark (the approved purple mark, design/brand/assets/logoPurple.png): no lettering, and it reads on both themes. */
export const LOGO = '/logo-mark.png';
