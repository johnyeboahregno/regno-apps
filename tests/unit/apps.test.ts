import { describe, expect, it } from 'vitest';
import raw from '../../src/lib/apps.json';
import { filterApps, isImageIcon, logoFor, parseApps, readTheme } from '../../src/lib/apps.ts';

const app = (over: Record<string, unknown> = {}) => ({ name: 'Lists', icon: '📝', url: 'https://list.regno.ai', summary: 'A list.', ...over });

describe('apps.json', () => {
  it('lists every Regno app with a page people open, on this server and the Courtly VPS (services such as mcp, simagent and tenders are not apps)', () => {
    const hosts = parseApps(raw).map((a) => new URL(a.url).host).sort();
    expect(hosts).toEqual([
      // This server (k3s)
      'code.regno.ai', 'dev.regno.ai', 'familychat.regno.ai', 'iq.regno.ai', 'john.regno.ai', 'lex.regno.ai', 'list.regno.ai',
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
  it('uses the dark logo on the light theme', () => {
    expect(logoFor('light')).toBe('/logov2_BLK.png');
    expect(logoFor('dark')).toBe('/logov2.png');
  });
});
