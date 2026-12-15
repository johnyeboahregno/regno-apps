// The launcher is installable on phones (ADR 0003): a web app manifest with the icons browsers require, every icon file
// present at its stated size, and each one (plus the manifest) a static file, which is served before the sign-in check (ADR 0004)
// so browsers and Google's icon fetcher can read it without signing in; tests/e2e/auth.spec.ts checks that over HTTP.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync('static/manifest.webmanifest', 'utf8'));
const html = readFileSync('src/app.html', 'utf8');
/** Width and height from a PNG's IHDR chunk. */
const pngSize = (file: string) => { const b = readFileSync(file); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

describe('installable app', () => {
  it('has the manifest fields browsers need to offer installation', () => {
    expect(manifest).toMatchObject({ name: 'Regno Apps', short_name: 'Regno Apps', start_url: '/', scope: '/', display: 'standalone' });
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('has 192 and 512 icons and a maskable icon, each a PNG of the stated size', () => {
    const sizes = manifest.icons.map((i: any) => `${i.sizes}/${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(['192x192/any', '512x512/any', '512x512/maskable']));
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png');
      expect(pngSize(`static${icon.src}`), icon.src).toBe(icon.sizes);
    }
    expect(pngSize('static/icons/apple-touch-icon.png')).toBe('180x180');
  });

  it('links the manifest, the theme colour and the Apple home-screen icon from every page', () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain(`<meta name="theme-color" content="${manifest.theme_color}" />`);
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
  });

  it('ships the manifest and every icon as static files (public: served before the sign-in check)', () => {
    const files = ['/manifest.webmanifest', ...manifest.icons.map((i: any) => i.src), '/icons/apple-touch-icon.png'];
    for (const f of files) expect(existsSync(`static${f}`), f).toBe(true);
  });
});
