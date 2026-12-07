import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from '../.test-build/ui-deps/node_modules/playwright/index.mjs';
const out = '.test-build/system-settings';
const baseURL = process.env.SESSION_REVIEW_URL || 'http://127.0.0.1:3107'; // isolated fixture only
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 } });
const page = await context.newPage(), errors = [], checks = [];
page.on('pageerror', e => errors.push(e.message));
async function check(name, fn) { await fn(); checks.push(name); console.log('PASS', name); }
async function login(p, user = 'demo') {
  await p.goto('/login'); await p.locator('#login-user').fill(user); await p.locator('#login-pass').fill('demo123');
  await p.locator('button[type=submit]').click(); await p.waitForURL('**/insights');
}
try {
  await login(page);
  await check('Settings opens security; dictionary moves to Reference', async () => {
    await page.goto('/settings'); await page.waitForURL('**/settings/security');
    await page.locator('#security-sessionMinutes').waitFor();
    assert.equal(await page.locator('.ss-tabs a[href="/reference/metrics"]').count(), 0);
    assert.equal(await page.locator('.ss-tabs a').count(), 3);
    assert.equal(await page.locator('.system-navigation a[href="/reference/metrics"]').count(), 0);
    await page.goto('/planning'); await page.locator('.budget-view-links a[href="/reference/metrics"]').waitFor();
    await page.goto('/settings/security'); await page.locator('#security-idleMinutes').waitFor();
  });
  await page.screenshot({ path: `${out}/settings-ar-desktop.png`, fullPage: true });
  const second = await browser.newContext({ baseURL }); const other = await second.newPage(); await login(other);
  await check('Save applies and persists; other sessions are revoked', async () => {
    await page.locator('#security-sessionMinutes').fill('5'); await page.locator('#security-idleMinutes').fill('1');
    await page.getByLabel('كلمة مرور حسابك الحالي لتأكيد تعديل الأمان', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'حفظ إعدادات الأمان', exact: true }).click();
    await page.locator('.admin-success').waitFor();
    await page.reload(); await page.locator('#security-sessionMinutes').waitFor();
    assert.equal(await page.locator('#security-sessionMinutes').inputValue(), '5');
    assert.equal(await page.locator('#security-idleMinutes').inputValue(), '1');
    await other.reload(); await other.waitForURL('**/login');
  });
  await second.close();
  await check('Dictionary legacy category and detail URLs preserve content', async () => {
    await page.goto('/settings/metrics?category=planning'); await page.waitForURL('**/reference/metrics?category=planning');
    assert.equal(await page.locator('.ss-tabs').count(), 0);
    await page.goto('/reference/metrics'); const href = await page.locator('.gl-card__link').first().getAttribute('href');
    await page.goto(href.replace('/reference/metrics/', '/settings/metrics/')); await page.waitForURL(`**${href}`);
    assert(await page.locator('main h1').isVisible());
  });
  for (const width of [390, 768, 1440]) await check(`Arabic settings fits ${width}px`, async () => {
    await page.setViewportSize({ width, height: 1000 }); await page.goto('/settings/security'); await page.locator('#security-sessionMinutes').waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (width === 390) await page.screenshot({ path: `${out}/settings-ar-mobile.png`, fullPage: true });
  });
  await check('English and dark mode retain security controls', async () => {
    await page.getByRole('button', { name: 'التبديل إلى الإنجليزية', exact: true }).click();
    await page.locator('.system-header').getByRole('button', { name: 'Dark mode', exact: true }).click();
    assert.equal(await page.locator('html').getAttribute('dir'), 'ltr');
    assert(await page.getByRole('heading', { name: 'Session & inactivity', exact: true }).isVisible());
    await page.screenshot({ path: `${out}/settings-en-dark.png`, fullPage: true });
  });
  await check('Local expiry revalidates; only server refusal signs the browser out', async () => {
    let expired = false, stale = true, logouts = 0;
    page.on('request', r => { if (r.url().endsWith('/api/auth/logout')) logouts++; });
    await page.route('**/api/auth/me', async route => {
      if (expired) return route.fulfill({ status: 401, json: { error: 'unauthenticated' } });
      if (!stale) return route.continue();
      stale = false; const response = await route.fetch(), json = await response.json(), now = Date.now();
      json.session = { ...json.session, serverNow: now, expiresAt: now + 800, idleUntil: now + 800 };
      return route.fulfill({ response, json });
    });
    await page.reload(); await page.locator('.iim-session-warning').waitFor();
    const rechecked = page.waitForResponse(r => r.url().endsWith('/api/auth/me'));
    await rechecked; assert(!page.url().includes('/login')); assert.equal(logouts, 0);
    expired = true; await page.reload();
    await page.waitForURL('**/login');
    assert(await page.getByRole('status').filter({ hasText: /session ended/i }).isVisible());
    assert.equal(logouts, 0, 'server refusal must not send a second revocation request');
    await page.unroute('**/api/auth/me');
  });
  await check('Read-only auditor sees settings but cannot edit', async () => {
    const read = await browser.newContext({ baseURL }), p = await read.newPage();
    await login(p, 'auditor'); await p.goto('/settings/security'); await p.locator('#security-sessionMinutes').waitFor();
    assert(await p.locator('#security-sessionMinutes').isDisabled());
    assert(await p.getByRole('button', { name: 'حفظ إعدادات الأمان', exact: true }).isDisabled());
    await read.close();
  });
  await check('Browser persistence follows the saved policy', async () => {
    const persistent = await browser.newContext({ baseURL });
    let p = await persistent.newPage(); await login(p); await p.goto('/settings/security');
    await p.getByLabel('حفظ تسجيل الدخول لهذه النافذة فقط', { exact: true }).uncheck();
    await p.getByLabel('كلمة مرور حسابك الحالي لتأكيد تعديل الأمان', { exact: true }).fill('demo123');
    await p.getByRole('button', { name: 'حفظ إعدادات الأمان', exact: true }).click(); await p.locator('.admin-success').waitFor();
    assert(await p.evaluate(() => !!localStorage.getItem('ib_auth')));
    await p.close(); p = await persistent.newPage(); await p.goto('/settings/security'); await p.locator('#security-sessionMinutes').waitFor();
    await p.getByLabel('حفظ تسجيل الدخول لهذه النافذة فقط', { exact: true }).check();
    await p.getByLabel('كلمة مرور حسابك الحالي لتأكيد تعديل الأمان', { exact: true }).fill('demo123');
    await p.getByRole('button', { name: 'حفظ إعدادات الأمان', exact: true }).click(); await p.locator('.admin-success').waitFor();
    assert.equal(await p.evaluate(() => localStorage.getItem('ib_auth')), null);
    await p.close(); p = await persistent.newPage(); await p.goto('/settings/security'); await p.waitForURL('**/login');
    await persistent.close();
  });
  assert.deepEqual(errors, []);
} finally {
  await fs.writeFile(`${out}/browser-review.json`, JSON.stringify({ checks, errors }, null, 2));
  await browser.close();
}
