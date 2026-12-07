import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ baseURL: 'http://127.0.0.1:3000', viewport: { width: 1440, height: 1000 } });
const out = '.test-build/ui-refresh-20261206';
const a11yOnly = process.argv.includes('--a11y-only');
const checks = [], errors = [], accessibility = [];
page.on('pageerror', e => errors.push(e.message));
async function go(path) {
  await page.goto(path); await page.locator('main h1').waitFor();
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
}
async function shot(name) {
  await page.screenshot({ path: `${out}/final-${name}.png` });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${name}: page overflow`);
  checks.push(name); console.log(`ok ${name}`);
}
async function audit(name) {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  accessibility.push({ name, violations: await page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa'] } })).violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) }))) });
}
try {
  await page.goto('/login');
  await page.locator('#login-user').fill('demo'); await page.locator('#login-pass').fill('demo123');
  await page.locator('button[type=submit]').click(); await page.waitForURL('**/insights**');
  await page.evaluate(() => { sessionStorage.setItem('ib_lang','en'); sessionStorage.setItem('ib_theme','light'); });
  if (!a11yOnly) {
  await go('/invoices');
  const search = page.locator('input.ft-ctl--search');
  const invoice = await page.locator('.il-id').first().innerText();
  await search.fill(invoice); await page.waitForTimeout(650);
  assert.ok((await page.locator('.il-id').allTextContents()).every(t => t === invoice));
  await shot('invoice-search'); await search.fill(''); await page.waitForTimeout(650);
  await page.locator('.il-id').first().click(); await page.waitForURL('**/invoices/**'); await page.locator('main h1').waitFor();
  await shot('invoice-detail'); await audit('invoice-detail-light');
  const detail = new URL(page.url()).pathname;
  await go('/products'); await page.locator('.ds-card').first().click();
  await page.locator('dialog[open]').waitFor(); await shot('source-dialog');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog[open]').count(),0);
  await go('/planning'); await page.getByRole('button', { name: 'Edit plan', exact: true }).click();
  await page.locator('.pe-overlay').waitFor();
  for (const tab of await page.locator('.pe-tab-btn').all()) { await tab.click(); await shot(`plan-tab-${await tab.getAttribute('id')}`); }
  await audit('plan-editor-light');
  await page.locator('.pe-iconbtn').first().click(); await page.locator('.pe-overlay').waitFor({ state:'hidden' });
  await go('/settings/users'); await page.locator('.adm-headact button').first().click();
  await page.locator('.adm-dialog').waitFor(); await shot('user-dialog'); await audit('user-dialog-light');
  await page.keyboard.press('Escape'); await page.locator('.adm-dialog').waitFor({ state:'hidden' });
  await go('/insights'); await page.getByRole('button', { name: 'Export report', exact: true }).click();
  await page.getByRole('dialog').waitFor(); await shot('export-dialog');
  await page.keyboard.press('Escape');
  await go('/smart-reports'); await page.getByRole('button', { name: /Conversation history/ }).click();
  await page.locator('.sr-drawer').waitFor(); await shot('conversation-history');
  await page.keyboard.press('Escape');
  }
  for (const theme of ['light','dark']) {
    await page.evaluate(t => sessionStorage.setItem('ib_theme',t),theme);
    for (const route of ['/insights','/invoices','/planning','/smart-reports','/settings/users','/products']) {
      await go(route); await audit(`${route}-${theme}`);
    }
  }
  for (const width of a11yOnly ? [] : [320,768,1024,1920]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => { sessionStorage.setItem('ib_lang','ar'); sessionStorage.setItem('ib_theme','light'); });
    const existing = JSON.parse(await readFile(`${out}/after-routes.json`)).results;
    const invoiceDetail = existing.find(r => r.route.startsWith('/invoices/'))?.route;
    for (const route of ['/insights','/invoices','/contracts','/planning','/products', ...(invoiceDetail ? [invoiceDetail] : [])]) {
      await go(route); await shot(`responsive-${width}-${route.split('/')[1]}`);
    }
    if (width <= 900) {
      await page.locator('.hd__start button').click(); await page.locator('.sidebar[data-open]').waitFor();
      await shot(`drawer-${width}`); await page.keyboard.press('Escape');
      assert.equal(await page.locator('.sidebar[data-open]').count(),0);
    } else {
      await page.locator('.sb-collapse').click(); await shot(`collapsed-${width}`);
      await page.locator('.sb-collapse').click();
    }
  }
} finally {
  await writeFile(`${out}/${a11yOnly ? 'accessibility-final' : 'interactions'}.json`,JSON.stringify({ checks, errors, accessibility },null,2));
  await browser.close();
}
assert.equal(errors.length,0);
