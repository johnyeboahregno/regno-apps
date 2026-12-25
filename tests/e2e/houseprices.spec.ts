import { expect, test } from '@playwright/test';
import { signIn } from './env.ts';

test('HP-1 /houseprices shows US metro prices, pages and filters sources', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(context);
  await page.goto('/houseprices');
  await expect(page.getByTestId('us-value')).toHaveText(/^\$\d/);
  await expect(page.getByTestId('metro')).toHaveCount(50);
  await expect(page.getByTestId('metro-page')).toContainText('Page 1 of');
  await page.getByTestId('metro-next').click();
  await expect(page.getByTestId('metro-page')).toContainText('Page 2 of');
  await page.getByTestId('metro-search').fill('Austin');
  await expect(page.getByTestId('metro').first()).toContainText('Austin');
  await page.getByTestId('source-type').selectOption('Paid');
  await expect(page.getByTestId('source').first()).toContainText('Paid');
  await page.getByTestId('source-search').fill('France');
  await expect(page.getByTestId('source-count')).toHaveText(/^0 of/);
  expect(errors).toEqual([]);
});

test('HP-2 /houseprices needs sign-in', async ({ page }) => {
  await page.goto('/houseprices');
  await expect(page).not.toHaveURL(/\/houseprices$/);
});
