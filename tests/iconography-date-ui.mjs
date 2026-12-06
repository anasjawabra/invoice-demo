import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href : 'playwright');
const out = '.audit-artifacts/2026-11-01-icons/calendar'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [], errors = [];
try {
  for (const lang of ['en', 'ar', 'zh']) for (const theme of ['light', 'dark']) for (const width of [1280, 375]) {
    const mode = { lang, theme, width };
    const context = await browser.newContext({ viewport: { width, height: 950 }, baseURL: 'http://127.0.0.1:4174', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(mode => { sessionStorage.setItem('ib_lang', mode.lang); sessionStorage.setItem('ib_theme', mode.theme); }, mode);
    await page.goto('/login'); await page.locator('input[autocomplete=username]').fill('demo'); await page.locator('input[autocomplete=current-password]').fill('demo123'); await page.locator('button[type=submit]').click(); await page.waitForURL(/insights/);
    await page.goto('/invoices');
    const input = page.locator('input[type=date]').first(); await input.waitFor();
    await input.scrollIntoViewIfNeeded(); const before = await input.inputValue(); const bounds = await input.boundingBox();
    // Click the actual native picker hit target, then choose the next day.
    await page.mouse.click(bounds.x + bounds.width - 14, bounds.y + bounds.height / 2);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
    const after = await input.inputValue(); assert.notEqual(after, before, `Picker selection: ${JSON.stringify(mode)}`);
    await page.screenshot({ path: `${out}/${lang}-${theme}-${width}.png` });
    results.push({ ...mode, before, after, pickerSelectionWorks: true });
    await context.close();
  }
} finally { await browser.close(); await writeFile(`${out}/results.json`, JSON.stringify({ results, errors }, null, 2)); }
assert.deepEqual(errors, []); console.log(`Native calendar selection passed in ${results.length} configurations.`);
