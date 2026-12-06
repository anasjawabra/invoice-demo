import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Csv01Icon, Pdf01Icon, Doc01Icon, Xls01Icon, Ppt01Icon, Image01Icon, FileUnknownIcon } from '@hugeicons/core-free-icons';
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href : 'playwright');
const out = process.env.UI_ICON_AUDIT_OUTPUT || '.audit-artifacts/2026-11-01-icons-reconfirm/files'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [], errors = [];
async function verifyIcon(locator, icon) {
  await locator.waitFor();
  const geometry = ['d', 'points', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'transform'];
  const expected = icon.map(([tag, attrs]) => [tag, Object.fromEntries(geometry.filter(k => attrs[k] != null).map(k => [k, String(attrs[k])]))]);
  const actual = await locator.evaluate((svg, keys) => [...svg.children].map(n => [n.tagName, Object.fromEntries(keys.filter(k => n.hasAttribute(k)).map(k => [k, n.getAttribute(k)]))]), geometry);
  assert.deepEqual(actual, expected);
  assert.equal(await locator.getAttribute('aria-hidden'), 'true');
}
try {
  for (const mode of [{ lang: 'en', theme: 'light', width: 1280 }, { lang: 'ar', theme: 'dark', width: 375 }, { lang: 'zh', theme: 'light', width: 1280 }]) {
    const context = await browser.newContext({ baseURL: process.env.UI_AUDIT_URL || 'http://127.0.0.1:3000', viewport: { width: mode.width, height: 950 }, reducedMotion: 'reduce' });
    const page = await context.newPage(); page.setDefaultTimeout(25000);
    page.on('pageerror', e => errors.push({ ...mode, message: e.message }));
    await page.addInitScript(m => { sessionStorage.setItem('ib_lang', m.lang); sessionStorage.setItem('ib_theme', m.theme); }, mode);
    await page.goto('/login'); await page.locator('input[autocomplete=username]').fill('demo'); await page.locator('input[autocomplete=current-password]').fill('demo123'); await page.locator('button[type=submit]').click(); await page.waitForURL(/insights/);
    await page.goto('/smart-reports'); await page.locator('#sr-input').fill('revenue report last month'); await page.locator('.sr-composer__btn').click(); await page.locator('.sr-card').first().waitFor();
    const download = page.waitForEvent('download');
    await page.locator('#sr-input').fill('export as CSV'); await page.locator('.sr-composer__btn').click();
    const file = await download.catch(() => null);
    if (!file) {
      await page.screenshot({ path: `${out}/export-failure-${mode.lang}.png` });
      console.log((await page.locator('body').innerText()).slice(-5000));
    }
    assert.ok(file, 'CSV export should download'); assert.match(file.suggestedFilename(), /\.csv$/);
    await verifyIcon(page.locator('.sr-filecard .sr-file__ico svg').last(), Csv01Icon);
    await page.locator('.sr-filecard').last().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/export-${mode.lang}.png` });
    await page.locator('#sr-file').setInputFiles({ name: 'icon-audit.csv', mimeType: 'text/csv', buffer: Buffer.from('invoice,amount\nA,125\nB,250\n') });
    await verifyIcon(page.locator('.sr-file .sr-file__ico svg').last(), Csv01Icon);
    await page.locator('.sr-file').last().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/attachment-${mode.lang}.png` });
    await page.locator('#sr-input').fill('summarize this file'); await page.locator('.sr-composer__btn').click();
    await verifyIcon(page.locator('.sr-bubble__files .sr-chip--file svg').last(), Csv01Icon);
    await page.locator('.sr-bubble__files').last().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/message-${mode.lang}.png` });
    if (!process.argv.includes('--production')) {
      await page.goto('/tests/iconography.html');
      for (const [i, icon] of [Pdf01Icon, Doc01Icon, Xls01Icon, Csv01Icon, Ppt01Icon, Image01Icon, FileUnknownIcon].entries()) await verifyIcon(page.locator('#file-icons svg').nth(i), icon);
      await page.screenshot({ path: `${out}/file-types-${mode.lang}.png` });
    }
    results.push({ ...mode, attachment: 'Hugeicons Csv01', message: 'Hugeicons Csv01', exportedFile: 'Hugeicons Csv01', download: file.suggestedFilename(), allSevenFileTypes: !process.argv.includes('--production') });
    await context.close(); console.log(`${mode.lang}: attachment, sent-message and downloaded-file icons verified`);
  }
} finally { await browser.close(); await writeFile(`${out}/results.json`, JSON.stringify({ results, errors }, null, 2)); }
assert.deepEqual(errors, []);
