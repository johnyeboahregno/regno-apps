// The launcher behind the Mothership gate (regno-apps #2, ADR 0002). Traefik does the sign-in check before a request gets here,
// so these tests play Traefik: they send (or leave out) the X-Regno-User header the gate adds.
import { expect, test } from '@playwright/test';

test.describe('signed in through the gate', () => {
  test.use({ extraHTTPHeaders: { 'x-regno-user': 'john@regno.ai' } });

  test('shows who is signed in', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.user')).toHaveText('john@regno.ai');
    await expect(page.locator('a.card').first()).toBeVisible();
  });
});

test.describe('sign out', () => {
  test.use({ extraHTTPHeaders: { 'x-regno-user': 'john@regno.ai' } });

  test('there is a Sign out button on the apps page and the dashboard when signed in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  test('it asks the app to sign out, and says so when that fails (the test server has no Mothership configured)', async ({ page }) => {
    await page.goto('/');
    const request = page.waitForRequest((r) => r.url().endsWith('/logout') && r.method() === 'POST');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await request;
    await expect(page.getByRole('alert')).toContainText('Could not sign out');
    await expect(page).toHaveURL(/\/$/);
  });
});

test('there is no Sign out button when nobody is signed in', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
});

test('/logout only accepts a POST, and refuses another site', async ({ request }) => {
  expect((await request.get('/logout', { maxRedirects: 0 })).status()).toBe(405);
  const crossSite = await request.post('/logout', { headers: { 'sec-fetch-site': 'cross-site' } });
  expect([403, 503]).toContain(crossSite.status()); // 503 here: no Mothership configured. Cross-site is refused first when it is.
  expect(crossSite.headers()['set-cookie']).toBeUndefined();
});

test.describe('a header that is not an email address', () => {
  test.use({ extraHTTPHeaders: { 'x-regno-user': '<img src=x onerror=alert(1)>' } });

  test('shows nothing, and runs nothing', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.user')).toHaveCount(0);
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  });
});

test('without the header, the page still works and names nobody', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.user')).toHaveCount(0);
});

test('every response carries the security headers, and is never cached for someone else', async ({ request }) => {
  // (/holding is a prerendered file, served without hooks; Traefik adds the headers to it: see tests/unit/manifest.test.ts.)
  for (const path of ['/', '/healthz']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const h = response.headers();
    expect(h['x-content-type-options'], path).toBe('nosniff');
    expect(h['referrer-policy'], path).toBe('same-origin');
    expect(h['x-robots-tag'], path).toBe('noindex');
    expect(h['x-frame-options'], path).toBe('DENY');
    expect(h['strict-transport-security'], path).toContain('max-age=');
  }
  expect((await request.get('/')).headers()['cache-control']).toBe('no-store');
});

test('the health check answers without any sign-in', async ({ request }) => {
  const response = await request.get('/healthz');
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe('ok');
});

test('the sign-in exchange fails closed (503) when the Mothership is not configured', async ({ request }) => {
  const response = await request.get('/_regno/gate/exchange?token=abc&to=%2F', { maxRedirects: 0 });
  expect(response.status()).toBe(503);
  expect(response.headers()['set-cookie']).toBeUndefined();
});

test('the holding page needs no JavaScript and reloads itself', async ({ request }) => {
  const html = await (await request.get('/holding')).text();
  expect(html).toContain('Back in a moment');
  expect(html).toContain('http-equiv="refresh"');
  expect(html).not.toMatch(/<script[^>]+src=/);
  // The CSS is inline. Any stylesheet link left in the page is disabled, so nothing is fetched from /_app/.
  expect(html).toContain('<style>');
  expect(html.match(/<link[^>]+rel="stylesheet"[^>]*>/g)?.filter((tag) => !tag.includes('disabled')) ?? []).toEqual([]);
});
