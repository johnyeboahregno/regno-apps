import { expect, test } from '@playwright/test';
import raw from '../../src/lib/apps.json' with { type: 'json' };

let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // The probed apps are not reachable from the test machine: that shows as down, not as a page error.
    if (m.type() === 'error') errors.push(m.text());
  });
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('shows a row per app and goes live over the event stream', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByTestId('row')).toHaveCount(raw.length);
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  for (const row of await page.getByTestId('row').all()) await expect(row).not.toHaveAttribute('data-health', 'unknown');
});

test('shows the build and who is signed in', async ({ page, request }) => {
  await page.goto('/dashboard');
  await expect(page.getByTestId('build')).toContainText(/^v\d+\.\d+\.\d+ · /);
  await expect(page.getByText('Signed-in account not shown.')).toBeVisible();
  const r = await request.get('/dashboard', { headers: { 'x-regno-user': 'me@example.com' } });
  expect(await r.text()).toContain('me@example.com');
});

test('the event stream is text/event-stream with a status event', async ({ page }) => {
  await page.goto('/');
  // The stream never ends, so read only the first chunk.
  const first = await page.evaluate(async () => {
    const ctl = new AbortController();
    const res = await fetch('/dashboard/events', { signal: ctl.signal });
    const chunk = (await res.body!.getReader().read()).value!;
    ctl.abort();
    return { type: res.headers.get('content-type'), text: new TextDecoder().decode(chunk) };
  });
  expect(first.type).toMatch(/^text\/event-stream/);
  expect(first.text).toMatch(/^event: status\ndata: \[/);
});

test('opening an app from the launcher shows it under Recently opened', async ({ page, context }) => {
  await context.route('**/*', (route) => (route.request().url().startsWith('http://127.0.0.1') ? route.continue() : route.abort()));
  await page.goto('/');
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('a.card').first().click()]);
  await popup.close();
  await page.goto('/dashboard');
  await expect(page.getByTestId('recent').locator('li')).toHaveCount(1);
});

test('the launcher links to the dashboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
