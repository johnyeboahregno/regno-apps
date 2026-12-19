import { expect, test } from '@playwright/test';
import { signIn } from './env.ts';
import raw from '../../src/lib/apps.json' with { type: 'json' };

// Page errors and console errors, including Content-Security-Policy violations, fail the test.
let errors: string[] = [];

test.beforeEach(async ({ page, context }) => {
  await signIn(context);
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('the main page has an Anchor button that opens /anchor in a new tab', async ({ page }) => {
  await page.goto('/');
  const anchor = page.locator('a.card').filter({ has: page.getByRole('heading', { name: 'Anchor', exact: true }) });
  await expect(anchor).toHaveCount(1);
  await expect(anchor).toHaveAttribute('href', 'https://apps.regno.ai/anchor');
  await expect(anchor).toHaveAttribute('target', '_blank');
});

test('lists every app as a card that opens its link in a new tab', async ({ page }) => {
  const cards = page.locator('a.card');
  await expect(cards).toHaveCount(raw.length);
  for (const app of raw) {
    const card = cards.filter({ has: page.getByRole('heading', { name: app.name }) });
    await expect(card).toHaveAttribute('href', app.url);
    await expect(card).toHaveAttribute('target', '_blank');
    await expect(card).toContainText(app.summary);
  }
});

test('search narrows the list and says when nothing matches', async ({ page }) => {
  const search = page.getByRole('searchbox', { name: 'Search apps' });
  await search.fill('familychat');
  await expect(page.locator('a.card')).toHaveCount(1);
  await search.fill('nothing-is-called-this');
  await expect(page.locator('a.card')).toHaveCount(0);
  await expect(page.getByText('No apps match')).toBeVisible();
  await search.fill('');
  await expect(page.locator('a.card')).toHaveCount(raw.length);
});

test('the theme toggle switches to light and is remembered, and the header shows the Regno mark on both themes', async ({ page }) => {
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('img.logo')).toHaveAttribute('src', '/logo-mark.png');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('img.logo')).toHaveAttribute('src', '/logo-mark.png');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('img.logo')).toHaveAttribute('src', '/logo-mark.png');
});

test('the layout is tidy: header in at most two rows, icon beside the text, nothing wider than the screen', async ({ page }) => {
  const box = async (sel: string) => (await page.locator(sel).first().boundingBox())!;
  const logo = await box('img.logo');
  const theme = await box('button.theme');
  const dash = await box('a.nav');
  const search = await box('input[type=search]');
  // Logo, Dashboard and the theme button share the top row.
  for (const b of [theme, dash]) expect(Math.abs(b.y + b.height / 2 - (logo.y + logo.height / 2))).toBeLessThan(8);
  // Search is on that row (desktop) or the one directly below (phone): never a third row.
  expect(search.y).toBeLessThan(logo.y + logo.height + 60);
  // Each card puts its icon to the left of its name.
  const icon = await box('a.card .icon');
  const name = await box('a.card h2');
  expect(icon.x + icon.width).toBeLessThanOrEqual(name.x);
  expect(Math.abs(icon.y - name.y)).toBeLessThan(16);
  // No sideways scrolling.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('is installable: the manifest and icons load and the security policy allows the manifest', async ({ page, request }) => {
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest.display).toBe('standalone');
  for (const icon of [...manifest.icons.map((i: any) => i.src), '/icons/apple-touch-icon.png']) {
    const r = await request.get(icon);
    expect(r.status(), icon).toBe(200);
    expect(r.headers()['content-type'], icon).toBe('image/png');
  }
  // The page's own request context: it carries the session (the plain request fixture would be sent to sign in).
  const csp = (await page.request.get('/')).headers()['content-security-policy'];
  expect(csp).toContain("manifest-src 'self'");
});

test('Chrome reports no installability errors', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await expect.poll(async () => (await cdp.send('Page.getAppManifest')).url).toContain('/manifest.webmanifest');
  expect((await cdp.send('Page.getAppManifest')).errors).toEqual([]);
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
});
