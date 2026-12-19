import { expect, request as playwrightRequest, test } from '@playwright/test';
import { ORIGIN, PROGRESS_TOKEN, signIn } from './env.ts';
import { LAYOUT } from '../../src/lib/anchor/plan.ts';

// The plan on this build may be the real (never committed) snapshot or the example: these tests hold for either (ADR 0006).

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

const push = async (body: unknown, token = PROGRESS_TOKEN) => {
  const api = await playwrightRequest.newContext({ baseURL: ORIGIN });
  const res = await api.post('/anchor/api/progress', { data: body, headers: { authorization: `Bearer ${token}` } });
  const out = { status: res.status(), body: await res.json() };
  await api.dispose();
  return out;
};

test('ANC-2/ANC-4 draws every room of the plan with its percentage and goes live', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.getByTestId('room')).toHaveCount(LAYOUT.length);
  await expect(page.getByTestId('overall')).toHaveText(/^\d+%$/);
  await expect(page.locator('[data-room="blueprint"]')).not.toHaveAttribute('data-state', 'todo');
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  await expect(page.getByTestId('roof')).toHaveAttribute('data-complete', 'false');
});

test('the house shows scaffolding until the roof is on, tape on rooms in progress and a tick on finished ones', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  await expect(page.getByTestId('chimney')).toBeVisible();
  // Every test here leaves the roof unfinished (the plan is never pushed to 100%).
  await expect(page.getByTestId('scaffold')).toBeVisible();
  await expect(page.getByTestId('tape')).toHaveCount(await page.locator('[data-testid="room"][data-state="doing"]').count());
  await expect(page.getByTestId('tick')).toHaveCount(await page.locator('[data-testid="room"][data-state="done"]').count());
  await expect(page.locator('[data-room="blueprint"] [data-testid="tape"], [data-room="blueprint"] [data-testid="tick"]')).toHaveCount(1);
});

test('everything fits on one screen on desktop: the page itself never scrolls', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'phones stack the panels and scroll');
  for (const [width, height] of [[1024, 640], [1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/anchor');
    await expect(page.getByTestId('room').first()).toBeVisible();
    const size = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth }));
    expect(size, `${width}x${height}`).toEqual({ h: height, w: width });
    await expect(page.getByTestId('panel')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.legend')).toBeInViewport({ ratio: 1 });
  }
});

test('ANC-8 choosing a room lists its items', async ({ page }) => {
  await page.goto('/anchor');
  await page.getByRole('button', { name: /^Kitchen, Phase 4/ }).click();
  await expect(page.getByTestId('panel')).toContainText('Kitchen');
  await expect(page.getByTestId('item').first()).toBeVisible();
  await expect(page.locator('[data-item^="4."]').first()).toBeVisible();
  await page.getByRole('button', { name: /^Garage, Phase 6/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('panel')).toContainText('Garage');
});

test('ANC-5/ANC-6 a pushed update shows up live, without a reload', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  const note = `Hallway item done ${Date.now()}`;
  expect((await push({ updates: [{ id: '1.1', state: 'done' }], note })).status).toBe(200);
  await expect(page.locator('[data-room="hallway"]')).not.toHaveAttribute('data-percent', '0');
  await expect(page.getByTestId('feed')).toContainText(note);
  await page.getByRole('button', { name: /^Hallway, Phase 1/ }).click();
  await expect(page.locator('[data-item="1.1"]')).toHaveAttribute('data-state', 'done');
});

test('ANC-6 the push endpoint wants the token and known items', async () => {
  expect((await push({ note: 'x' }, 'wrong-token-wrong-token-wrong-token')).status).toBe(401);
  const bad = await push({ updates: [{ id: 'Z.1', state: 'done' }] });
  expect(bad.status).toBe(400);
  expect(bad.body.error).toMatch(/Unknown item/);
});

test('ANC-1 /anchor and its event stream need a session', async () => {
  const api = await playwrightRequest.newContext({ baseURL: ORIGIN });
  expect((await api.get('/anchor', { headers: { accept: 'application/json' }, maxRedirects: 0 })).status()).toBe(401);
  expect((await api.get('/anchor/events', { maxRedirects: 0 })).status()).toBe(401);
  const page = await api.get('/anchor', { headers: { accept: 'text/html' }, maxRedirects: 0 });
  expect(page.status()).toBe(303);
  expect(page.headers().location).toBe('/login/regno');
  await api.dispose();
});

test('ANC-5 the event stream is text/event-stream starting with a progress event', async ({ page }) => {
  await page.goto('/anchor');
  const first = await page.evaluate(async () => {
    const ctl = new AbortController();
    const res = await fetch('/anchor/events', { signal: ctl.signal });
    const chunk = (await res.body!.getReader().read()).value!;
    ctl.abort();
    return { type: res.headers.get('content-type'), text: new TextDecoder().decode(chunk) };
  });
  expect(first.type).toMatch(/^text\/event-stream/);
  expect(first.text).toMatch(/^event: progress\ndata: \{"rev":/);
});
