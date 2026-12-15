// Sign in with Regno (#17, ADR 0004), end to end against a fake auth.regno.ai (fake-issuer.mjs): the real redirects, PKCE,
// code exchange and a signed ID token, then the app's own session. Plus what a request without a session gets, and Sign out.
import { expect, test } from '@playwright/test';
import { ISSUER, ORIGIN, signIn } from './env.ts';

test.describe('signing in', () => {
  test('a visit without a session goes to auth.regno.ai and comes back signed in', async ({ page, context }) => {
    const toIssuer = page.waitForRequest((r) => r.url().startsWith(`${ISSUER}/auth?`));
    await page.goto('/');
    const auth = new URL((await toIssuer).url());
    expect(auth.searchParams.get('client_id')).toBe('apps');
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
    expect(auth.searchParams.get('scope')).toBe('openid email');
    await expect(page).toHaveURL(`${ORIGIN}/`);
    await expect(page.locator('a.card').first()).toBeVisible();
    await expect(page.getByText('john@regno.ai')).toBeVisible();
    const session = (await context.cookies()).find((c) => c.name === 'regno_apps');
    expect(session?.httpOnly).toBe(true);
    expect((await context.cookies()).find((c) => c.name === 'regno_apps_signin')).toBeUndefined(); // one use
  });

  test('an account auth.regno.ai refuses lands on a page that says so, signed out', async ({ page, request, context }) => {
    await request.post(`${ISSUER}/test/deny`);
    await page.goto('/');
    await expect(page).toHaveURL(`${ORIGIN}/signed-out?reason=denied`);
    await expect(page.getByRole('heading', { name: 'No access' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Use a different account' })).toHaveAttribute('href', /\/session\/end\?client_id=apps&post_logout_redirect_uri=/);
    expect((await context.cookies()).find((c) => c.name === 'regno_apps')).toBeUndefined();
  });

  test('a callback that this browser did not start signs nobody in', async ({ page, context }) => {
    await page.goto('/login/regno/callback?code=stolen&state=whatever');
    await expect(page).toHaveURL(`${ORIGIN}/signed-out?reason=expired`);
    expect((await context.cookies()).find((c) => c.name === 'regno_apps')).toBeUndefined();
  });
});

test.describe('without a session', () => {
  test('a page visit is sent to sign in; the app\'s own requests get 401', async ({ request }) => {
    const pageVisit = await request.get('/', { headers: { accept: 'text/html' }, maxRedirects: 0 });
    expect(pageVisit.status()).toBe(303);
    expect(pageVisit.headers().location).toBe('/login/regno');
    expect((await request.get('/dashboard', { headers: { accept: 'application/json' }, maxRedirects: 0 })).status()).toBe(401);
    expect((await request.get('/dashboard/events', { headers: { accept: 'text/event-stream' }, maxRedirects: 0 })).status()).toBe(401);
  });

  test('a changed session cookie counts as none', async ({ context, request }) => {
    await signIn(context);
    const [cookie] = await context.cookies();
    const tampered = await request.get('/', { headers: { accept: 'text/html', cookie: `regno_apps=${cookie.value.replace(/.$/, 'x')}` }, maxRedirects: 0 });
    expect(tampered.status()).toBe(303);
  });

  test('the health check, the install files, the icons and the holding page need no sign-in', async ({ request }) => {
    for (const path of ['/healthz', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png', '/logo-mark.png', '/icons/apps/kova.png', '/holding']) {
      expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(200);
    }
  });

  test('responses carry the security headers', async ({ request }) => {
    for (const path of ['/', '/healthz', '/signed-out']) {
      const h = (await request.get(path, { maxRedirects: 0 })).headers();
      expect(h['x-content-type-options'], path).toBe('nosniff');
      expect(h['x-frame-options'], path).toBe('DENY');
      expect(h['referrer-policy'], path).toBe('same-origin');
    }
  });
});

test.describe('signed in', () => {
  test.beforeEach(async ({ context }) => signIn(context));

  test('shows who is signed in, and a Sign out button on both pages', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('john@regno.ai')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  test('Sign out ends the app session, signs out of Regno at the issuer and lands on the signed-out page', async ({ page, context }) => {
    await page.goto('/');
    const toIssuer = page.waitForRequest((r) => r.url().startsWith(`${ISSUER}/session/end?`));
    await page.getByRole('button', { name: 'Sign out' }).click();
    const end = new URL((await toIssuer).url());
    expect(end.searchParams.get('client_id')).toBe('apps');
    expect(end.searchParams.get('post_logout_redirect_uri')).toBe(`${ORIGIN}/signed-out`);
    await expect(page).toHaveURL(`${ORIGIN}/signed-out`);
    await expect(page.getByRole('heading', { name: 'Signed out' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in with Regno' })).toBeVisible();
    expect((await context.cookies()).find((c) => c.name === 'regno_apps')).toBeUndefined();
  });

  test('Sign out refuses a request from another site and keeps the session', async ({ page, context }) => {
    await page.goto('/');
    const cookie = (await context.cookies()).find((c) => c.name === 'regno_apps')!;
    const response = await page.request.post('/logout', { headers: { 'sec-fetch-site': 'cross-site' } });
    expect(response.status()).toBe(403);
    expect(response.headers()['set-cookie']).toBeUndefined();
    expect((await context.cookies()).find((c) => c.name === 'regno_apps')?.value).toBe(cookie.value);
  });

  test('/logout only accepts a POST', async ({ request }) => {
    expect((await request.get('/logout', { maxRedirects: 0 })).status()).toBe(405);
  });
});

test('the holding page needs no JavaScript and reloads itself', async ({ request }) => {
  const html = await (await request.get('/holding')).text();
  expect(html).toContain('Back in a moment');
  expect(html).toContain('http-equiv="refresh"');
  expect(html).not.toMatch(/<script[^>]+src=/);
});
