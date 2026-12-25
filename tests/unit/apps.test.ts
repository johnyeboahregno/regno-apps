import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import raw from '../../src/lib/apps.json';
import { filterApps, isImageIcon, LOGO, parseApps, readTheme } from '../../src/lib/apps.ts';

const app = (over: Record<string, unknown> = {}) => ({ name: 'Lists', icon: '📝', url: 'https://list.regno.ai', summary: 'A list.', ...over });

describe('apps.json', () => {
  it('lists every Regno app with a page people open, on this server and the Courtly VPS (services such as mcp, simagent and tenders are not apps)', () => {
    const hosts = parseApps(raw).map((a) => new URL(a.url).host).sort();
    expect(hosts).toEqual([
      // This server (k3s)
      'apps.regno.ai', 'apps.regno.ai', 'code.regno.ai', 'dev.regno.ai', 'familychat.regno.ai', 'iq.regno.ai', 'john.regno.ai', 'john.regno.ai', 'lex.regno.ai',
      'list.regno.ai',
      'mothership.regno.ai',
      // The Courtly VPS (Docker Compose behind Courtly's Caddy)
      'ash.regno.ai', 'john.okyema.work', 'kova.regno.ai', 'lifeline.regno.ai', 'ofie.regno.ai', 'play.courtly.win', 'uni.sika.digital'
    ].sort());
  });

  it('is valid: every app has a name, icon, https link and summary, with no duplicates', () => {
    const apps = parseApps(raw);
    expect(apps.length).toBeGreaterThan(0);
  });
});

describe('app icons', () => {
  it('every icon that is a path on this site is a real PNG in static/', () => {
    const png = [0x89, 0x50, 0x4e, 0x47];
    const paths = (raw as { icon: string }[]).map((a) => a.icon).filter((icon) => icon.startsWith('/'));
    expect(paths.length).toBeGreaterThan(0);
    for (const icon of paths) {
      const file = `static${icon}`;
      expect(existsSync(file), file).toBe(true);
      expect([...readFileSync(file).subarray(0, 4)], file).toEqual(png);
      expect(statSync(file).size, `${file} should be a small icon`).toBeLessThan(20_000);
    }
  });
  it('no icon file is left unused', () => {
    const used = new Set((raw as { icon: string }[]).map((a) => a.icon));
    for (const file of readdirSync('static/icons/apps')) expect(used.has(`/icons/apps/${file}`), file).toBe(true);
  });
});

describe('parseApps', () => {
  it('sorts by name and trims values', () => {
    expect(parseApps([app({ name: ' Zed ' }), app({ name: 'Alpha' })]).map((a) => a.name)).toEqual(['Alpha', 'Zed']);
  });
  it('refuses a list that is not an array', () => {
    expect(() => parseApps({})).toThrow('must be a list');
  });
  it.each(['name', 'icon', 'url', 'summary'])('refuses an app with no %s', (key) => {
    expect(() => parseApps([app({ [key]: '' })])).toThrow(`"${key}" is missing`);
  });
  it.each(['http://list.regno.ai', 'javascript:alert(1)', 'data:text/html,x'])('refuses the link %s', (url) => {
    expect(() => parseApps([app({ url })])).toThrow();
  });
  it('refuses an app listed twice (ignoring case)', () => {
    expect(() => parseApps([app(), app({ name: 'LISTS' })])).toThrow('listed twice');
  });
  it('refuses icon images that are not https or on this site', () => {
    expect(() => parseApps([app({ icon: 'http://x.test/i.png' })])).toThrow('icon');
    expect(() => parseApps([app({ icon: '//x.test/i.png' })])).toThrow('icon');
  });
});

describe('isImageIcon', () => {
  it('treats https URLs and site paths as images, anything else as text', () => {
    expect(isImageIcon('https://x.test/i.png')).toBe(true);
    expect(isImageIcon('/icons/i.png')).toBe(true);
    expect(isImageIcon('//x.test/i.png')).toBe(false);
    expect(isImageIcon('📝')).toBe(false);
  });
});

describe('filterApps', () => {
  const apps = parseApps([app(), app({ name: 'Family Chat', url: 'https://familychat.regno.ai', summary: 'Chat with Claude.' })]);
  it('returns everything for an empty search', () => {
    expect(filterApps(apps, '  ')).toHaveLength(2);
  });
  it('matches name, summary and host, ignoring case, needing every word', () => {
    expect(filterApps(apps, 'CHAT').map((a) => a.name)).toEqual(['Family Chat']);
    expect(filterApps(apps, 'claude')).toHaveLength(1);
    expect(filterApps(apps, 'list.regno')).toHaveLength(1);
    expect(filterApps(apps, 'chat lists')).toHaveLength(0);
  });
});

describe('theme', () => {
  it('defaults to dark and only accepts light otherwise', () => {
    expect(readTheme(null)).toBe('dark');
    expect(readTheme('purple')).toBe('dark');
    expect(readTheme('light')).toBe('light');
  });
  it('shows the Regno mark only, one file for both themes: a real PNG in static/', () => {
    expect(LOGO).toBe('/logo-mark.png');
    expect([...readFileSync(`static${LOGO}`).subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });
});
