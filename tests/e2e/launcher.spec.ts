import { expect, test } from '@playwright/test';
import raw from '../../src/lib/apps.json' with { type: 'json' };

// Page errors and console errors, including Content-Security-Policy violations, fail the test.
let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
});

test.afterEach(() => {
  expect(errors).toEqual([]);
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

test('the theme toggle switches to light, swaps the logo and is remembered', async ({ page }) => {
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('img.logo')).toHaveAttribute('src', '/logov2.png');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('img.logo')).toHaveAttribute('src', '/logov2_BLK.png');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('img.logo')).toHaveAttribute('src', '/logov2_BLK.png');
});
