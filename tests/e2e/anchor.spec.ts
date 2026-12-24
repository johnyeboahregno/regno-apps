import { expect, request as playwrightRequest, test } from '@playwright/test';
import { ORIGIN, PROGRESS_TOKEN, signIn } from './env.ts';
import { existsSync, readFileSync } from 'node:fs';
import { buildRooms, levelsOf } from '../../src/lib/anchor/plan.ts';

// The plan this build carries: the local snapshot when there is one, else the committed example (anchor-data.ts does the same).
const planFile = existsSync('src/lib/anchor/plan.json') ? 'src/lib/anchor/plan.json' : 'src/lib/anchor/plan.example.json';
const ROOMS = buildRooms(JSON.parse(readFileSync(planFile, 'utf8')));
const LEVELS = levelsOf(ROOMS);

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
  await expect(page.getByTestId('room')).toHaveCount(ROOMS.length);
  await expect(page.getByTestId('overall')).toHaveText(/^\d+%$/);
  await expect(page.locator('[data-room="D"]')).not.toHaveAttribute('data-state', 'todo');
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  await expect(page.getByTestId('levels')).toHaveAttribute('data-complete', 'false');
});

test('ANC-13 phases sit on levels set by what they depend on, linked by lines, with no house names', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  await expect(page.getByTestId('levels')).toHaveAttribute('data-levels', String(Math.max(...LEVELS.values()) + 1));
  for (const r of ROOMS) await expect(page.locator(`[data-room="${r.id}"]`)).toHaveAttribute('data-level', String(LEVELS.get(r.id)));
  await expect(page.getByTestId('link')).toHaveCount(ROOMS.reduce((n, r) => n + r.dependsOn.length, 0));
  // A phase is drawn above every phase it depends on.
  for (const r of ROOMS) {
    const top = (await page.locator(`[data-room="${r.id}"]`).boundingBox())!.y;
    for (const d of r.dependsOn) expect(top).toBeLessThan((await page.locator(`[data-room="${d}"]`).boundingBox())!.y);
  }
  await expect(page.locator('section.plan')).not.toContainText(/Kitchen|Garage|Hallway|Attic|Basement|roof/i);
  await expect(page.getByTestId('tick')).toHaveCount(await page.locator('[data-testid="room"][data-state="done"]').count());
});

test('ANC-13 choosing a phase shows what it builds on and what needs it, and the chips move between phases', async ({ page }) => {
  await page.goto('/anchor');
  const four = ROOMS.find((r) => r.id === '4')!;
  await page.getByRole('button', { name: /^Phase 4:/ }).click();
  for (const d of four.dependsOn) await expect(page.getByTestId('builds-on')).toContainText(`Phase ${d}`);
  for (const r of ROOMS.filter((x) => x.dependsOn.includes('4'))) await expect(page.getByTestId('needed-by')).toContainText(`Phase ${r.id}`);
  await expect(page.locator('[data-testid="link"][data-to="4"]').first()).toHaveClass(/\bon\b/);
  await page.getByTestId('builds-on').getByRole('button', { name: `Phase ${four.dependsOn[0]}` }).click();
  await expect(page.getByTestId('panel')).toContainText(`Phase ${four.dependsOn[0]}`);
  await page.getByRole('button', { name: /^Phase D:/ }).click();
  await expect(page.getByTestId('builds-on')).toContainText('starting point');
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
  await page.getByRole('button', { name: /^Phase 4:/ }).click();
  await expect(page.getByTestId('panel')).toContainText('Phase 4');
  await expect(page.getByTestId('item').first()).toBeVisible();
  await expect(page.locator('[data-item^="4."]').first()).toBeVisible();
  await page.getByRole('button', { name: /^Phase 6:/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('panel')).toContainText('Phase 6');
});

test('ANC-5/ANC-6 a pushed update shows up live, without a reload', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.getByTestId('live')).toHaveAttribute('data-state', 'live', { timeout: 15_000 });
  const note = `Phase 1 item done ${Date.now()}`;
  expect((await push({ updates: [{ id: '1.1', state: 'done' }], note })).status).toBe(200);
  await expect(page.locator('[data-room="1"]')).not.toHaveAttribute('data-percent', '0');
  await expect(page.getByTestId('feed')).toContainText(note);
  await page.getByRole('button', { name: /^Phase 1:/ }).click();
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

test('the header has no background, only a bottom border', async ({ page }) => {
  await page.goto('/anchor');
  const header = page.locator('header').first();
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(header).toHaveCSS('border-bottom-style', 'solid');
  await expect(header).toHaveCSS('border-bottom-width', '1px');
});

test('reads simply: steps from the bottom, plain labels, no greyed-out phases', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.getByTestId('level-label').first()).toHaveText('Step 1');
  await expect(page.getByTestId('panel')).toContainText('Needs first');
  await expect(page.getByTestId('panel')).toContainText('Unlocks');
  await expect(page.locator('section.plan')).not.toContainText('arrow');
  for (const room of await page.getByTestId('room').all()) await expect(room).toHaveCSS('opacity', '1');
});

test('uses the Regno Corporate style: warm paper, white cards, no theme switch', async ({ page }) => {
  await page.goto('/anchor');
  await expect(page.locator('.page').first()).toHaveCSS('background-color', 'rgb(251, 249, 244)');
  await expect(page.locator('section.plan')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('section.plan')).toHaveCSS('border-top-left-radius', '8px');
  await expect(page.getByRole('button', { name: /theme/i })).toHaveCount(0);
});

test('the page has two tabs: the Anchor build opens first, and the gap plan is a tree grid', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'the tree is checked once, on desktop');
  await page.goto('/anchor');
  await expect(page.getByRole('tab', { name: 'Anchor app work' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('panel-work')).toBeVisible();
  await expect(page.getByTestId('panel-gap')).toBeHidden();

  await page.getByRole('tab', { name: 'Atlas 10 gap plan' }).click();
  await expect(page.getByTestId('panel-gap')).toBeVisible();
  // The tree scrolls inside its own box: the page itself still fits a small desktop screen.
  await page.setViewportSize({ width: 1024, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(640);
  await expect(page.getByTestId('panel-work')).toBeHidden();
  const grid = page.getByRole('treegrid');
  await expect(grid).toBeVisible();
  // Layout: the toolbar keeps its own height (it once stretched to fill the card), the grid sits right under it, and the
  // button has the page's look, not the browser's default grey.
  const button = (await page.getByTestId('expand-all').boundingBox())!;
  expect(button.height).toBeLessThan(40);
  expect((await grid.boundingBox())!.y - (button.y + button.height)).toBeLessThan(16);
  await expect(page.getByTestId('expand-all')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.getByRole('tab', { name: 'Anchor app work' })).toHaveCSS('border-top-width', '0px');
  const top = page.locator('[role="row"][aria-level="1"]');
  await expect(top).toHaveCount(2);
  await expect(top.first()).toHaveAttribute('aria-expanded', 'false');
  // Children appear only when their parent opens; the arrow keys open and close rows.
  await expect(page.locator('[role="row"][aria-level="2"]')).toHaveCount(0);
  await top.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(top.first()).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('[role="row"][aria-level="2"]').first()).toBeVisible();
  await page.keyboard.press('ArrowRight'); // into the first child
  await expect(page.locator('[role="row"][aria-level="2"]').first()).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // back to the parent
  await expect(top.first()).toBeFocused();
  await page.keyboard.press('ArrowLeft'); // closes it
  await expect(top.first()).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId('expand-all').click();
  await expect(page.locator('[role="row"][aria-level="3"]').first()).toBeVisible();
  // Every row has a level, a position and a set size, so assistive technology can read the hierarchy.
  for (const row of await page.locator('[role="row"][data-id]').all()) {
    await expect(row).toHaveAttribute('aria-posinset', /^\d+$/);
    await expect(row).toHaveAttribute('aria-setsize', /^\d+$/);
  }
  // The arrow keys move between tabs, and wrap round.
  await page.getByRole('tab', { name: 'Atlas 10 gap plan' }).press('ArrowRight');
  await expect(page.getByTestId('panel-work')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Anchor app work' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('panel-gap')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Atlas 10 gap plan' })).toBeFocused();
});
