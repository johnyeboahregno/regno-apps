// Draws the installable-app icons in static/icons from the Regno brand mark (scripts/assets/logo-mark.png, the owner's
// white RegnoLogo_WHT.png), recoloured Regno blue (--signal-blue) on the Midnight background (--bg). Run after changing either:
//   eval "$(bash scripts/e2e-browser-libs.sh)" && node scripts/make-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BG = '#0a0c16'; // --bg in src/app.css (Midnight)
const MARK = '#4f8dff'; // --signal-blue in src/app.css
const mark = `data:image/png;base64,${readFileSync('scripts/assets/logo-mark.png').toString('base64')}`;
// [file, size, share of the square the mark fills]. Maskable icons keep the mark inside the 80% safe circle.
const icons = [
  ['icon-192.png', 192, 0.7],
  ['icon-512.png', 512, 0.7],
  ['maskable-512.png', 512, 0.5],
  ['apple-touch-icon.png', 180, 0.62]
];

const browser = await chromium.launch();
for (const [file, size, share] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const m = Math.round(size * share);
  await page.setContent(`<body style="margin:0;width:${size}px;height:${size}px;background:${BG};display:grid;place-items:center">
    <div style="width:${m}px;height:${m}px;background:${MARK};-webkit-mask:url(${mark}) center/contain no-repeat;mask:url(${mark}) center/contain no-repeat"></div></body>`);
  await page.screenshot({ path: `static/icons/${file}`, omitBackground: false });
  await page.close();
}
await browser.close();
console.log(`Wrote ${icons.length} icons to static/icons`);
