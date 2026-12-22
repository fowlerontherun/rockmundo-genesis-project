import { expect, test, type Browser } from '@playwright/test';

const userId = '00000000-0000-4000-8000-000000000001';
const profileId = '00000000-0000-4000-8000-000000000002';
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'fixture@example.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const profile = {
  id: profileId, user_id: userId, is_active: true, died_at: null, deleted_at: null,
  username: 'width-fixture', display_name: 'Width Fixture', level: 1, fame: 0, cash: 0,
  health: 100, energy: 100, happiness: 100, created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};
const v2 = process.env.VITE_UI_V2_ENABLED === 'true';

async function freshPage(browser: Browser, width: number, baseURL: string) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, baseURL, serviceWorkers: 'block' });
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const token = [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ sub: userId, aud: 'authenticated', role: 'authenticated', exp: expiry })).toString('base64url'),
    'fixture',
  ].join('.');
  const backend = 'http://127.0.0.1:54321';
  const session = { access_token: token, refresh_token: 'fixture', expires_at: expiry, expires_in: 3600, token_type: 'bearer', user };
  await context.addInitScript(({ session }) => {
    if (!localStorage.getItem('sb-127-auth-token')) localStorage.setItem('sb-127-auth-token', JSON.stringify(session));
  }, { session });
  // The browser may only talk to the local built app. No real account or backend is used.
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === new URL(baseURL).origin) return route.continue();
    if (url.origin !== backend) return route.abort();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
      'access-control-allow-methods': 'GET,HEAD,POST,PATCH,DELETE,OPTIONS',
      'access-control-expose-headers': 'content-range',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/auth/v1/user') return route.fulfill({ json: user, headers: cors });
    if (url.pathname === '/rest/v1/rpc/get_user_role') return route.fulfill({ json: 'user', headers: cors });
    const isProfiles = url.pathname === '/rest/v1/profiles';
    const isLiving = url.searchParams.get('died_at') !== 'not.is.null';
    const rows = isProfiles && isLiving ? [profile] : [];
    if (request.method() === 'HEAD') {
      return route.fulfill({ status: 200, headers: { ...cors, 'content-range': rows.length ? '0-0/1' : '*/0' } });
    }
    const single = request.headers().accept?.includes('vnd.pgrst.object');
    return route.fulfill({ json: single ? (rows[0] ?? null) : rows, headers: cors });
  });
  return { context, page: await context.newPage() };
}

test.describe('normal production view entry', () => {

  for (const width of [768, 1280]) {
    test(`${width}px offers the companion and preserves a schedule deep link`, async ({ browser, baseURL }) => {
      const { context, page } = await freshPage(browser, width, baseURL!);
      try {
        await page.goto('/schedule#mobile-week-schedule');
        await expect(page.getByRole('heading', { name: v2 ? 'Choose your game view' : 'Desktop Only' })).toBeVisible();
        await expect(page.getByText(`Current width: ${width}px`, { exact: false })).toBeVisible();
        await page.getByRole('link', { name: 'Open mobile companion', exact: true }).click();
        await expect(page).toHaveURL(/\/mobile#mobile-week-schedule$/);
        await expect(page.getByText('Upcoming week', { exact: true })).toBeInViewport();
      } finally { await context.close(); }
    });

    test(`${width}px permits explicit full-game entry`, async ({ browser, baseURL }) => {
      const { context, page } = await freshPage(browser, width, baseURL!);
      try {
        await page.goto('/schedule');
        await expect(page.getByRole('heading', { name: v2 ? 'Choose your game view' : 'Desktop Only' })).toBeVisible();
        await page.getByRole('button', { name: v2 ? 'Open full game' : 'Preview anyway (dev)' }).click();
        await expect(page.locator('#main-content')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Schedule', exact: true })).toBeVisible();
        await expect(page).toHaveURL(/\/schedule$/);
        await expect(page.getByRole('heading', { name: v2 ? 'Choose your game view' : 'Desktop Only' })).toHaveCount(0);
      } finally { await context.close(); }
    });
  }

  test('390px automatically opens the companion at the requested section', async ({ browser, baseURL }) => {
    const { context, page } = await freshPage(browser, 390, baseURL!);
    try {
      await page.goto('/schedule#mobile-week-schedule');
      await expect(page).toHaveURL(/\/mobile#mobile-week-schedule$/);
      await expect(page.getByText('Upcoming week', { exact: true })).toBeInViewport();
    } finally { await context.close(); }
  });
});
