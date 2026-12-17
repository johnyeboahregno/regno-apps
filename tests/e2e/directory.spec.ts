// The App Directory (#20): a side menu tree of every repository I have committed to, org > repo > kind, for signed-in members.
// The data is the local snapshot (never committed). Tests that need repositories are skipped when there is no snapshot.
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Entry } from '../../src/lib/directory.ts';
import { signIn } from './env.ts';

// Read straight from the file (the app's own loader needs the build; a test runs in plain Node).
const SNAPSHOT = 'src/lib/directory.json';
const snapshotMissing = !existsSync(SNAPSHOT);
const raw: Entry[] = snapshotMissing ? [] : JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
const orgs = [...new Set(raw.map((e) => e.org))].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let errors: string[] = [];
test.beforeEach(async ({ page, context }) => {
  await signIn(context);
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('the menu has one branch per organisation, each with its repositories', async ({ page }) => {
  test.skip(snapshotMissing, 'no snapshot on this build');
  await page.goto('/directory');
  await expect(page.getByRole('heading', { name: 'App Directory' })).toBeVisible();
  await expect(page.locator('nav details')).toHaveCount(orgs.length);
  for (const org of orgs) {
    const branch = page.locator('nav details', { has: page.locator('summary .org', { hasText: new RegExp(`^${escape(org)}$`) }) });
    await expect(branch, org).toHaveCount(1);
    await expect(branch.locator('li a'), org).toHaveCount(raw.filter((e) => e.org === org).length);
  }
});

test('every repository in the menu has a kind: app, website or other', async ({ page }) => {
  await page.goto('/directory');
  const kinds = await page.locator('nav li .kind').allTextContents();
  expect(kinds.length).toBe(raw.length);
  for (const k of kinds) expect(['app', 'website', 'other']).toContain(k);
});

test('choosing a repository shows its details, with a link to GitHub', async ({ page }) => {
  test.skip(snapshotMissing, 'no snapshot on this build');
  const pick = raw[0];
  await page.goto('/directory');
  await page.locator('nav li a', { hasText: pick.name }).first().click();
  await expect(page).toHaveURL(new RegExp(`repo=${escape(encodeURIComponent(`${pick.org}/${pick.name}`))}`));
  await expect(page.getByRole('heading', { name: pick.name })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open on GitHub ↗' })).toHaveAttribute('href', `https://github.com/${pick.org}/${pick.name}`);
  await expect(page.locator('nav li a[aria-current="page"]')).toContainText(pick.name);
});

test('an unknown repository selects nothing and shows the overview', async ({ page }) => {
  await page.goto('/directory?repo=' + encodeURIComponent('org-a/not-a-repo') + '&x=../../etc');
  await expect(page.getByRole('heading', { name: 'Everything I have committed to' })).toBeVisible();
  await expect(page.locator('main table tbody tr')).toHaveCount(orgs.length);
});

test('the launcher links to the directory', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'App Directory' }).click();
  await expect(page).toHaveURL(/\/directory$/);
});

test('signed out, the directory is not shown', async ({ request }) => {
  const response = await request.get('/directory', { headers: { accept: 'text/html' }, maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toBe('/login/regno');
});
