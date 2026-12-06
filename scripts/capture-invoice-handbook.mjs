// Capture read-only demo pages and verify the promoted navigation links.
// UI_PLAYWRIGHT_MODULE points to an installed Playwright entry point.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href);
const out = '.audit-artifacts/invoice-handbook-2026-10-29';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ baseURL: process.env.UI_AUDIT_URL || 'http://127.0.0.1:4186', viewport: { width: 1440, height: 1100 } });
await context.addInitScript(() => { if (!sessionStorage.getItem('ib_lang')) sessionStorage.setItem('ib_lang', 'en'); sessionStorage.setItem('ib_demo_today', '2026-10-29'); });
const page = await context.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
const shots = [], checks = [];
async function go(path) { await page.goto(path); await page.waitForLoadState('networkidle'); await page.locator(path === '/login' ? '#login-username' : 'h1').first().waitFor(); await page.evaluate(() => document.fonts.ready); }
async function capture(id, path, selectors = []) {
  if (path) await go(path);
  const regions = [];
  for (const [selector, label] of selectors) {
    const loc = page.locator(selector).first();
    if (!await loc.count()) continue;
    const box = await loc.boundingBox();
    if (box && box.y >= 0 && box.y < 1060) regions.push({ ...box, height: Math.min(box.height, 1090 - box.y), label });
  }
  await page.screenshot({ path: `${out}/${id}.jpg`, type: 'jpeg', quality: 83 });
  shots.push({ id, path: new URL(page.url()).pathname + new URL(page.url()).search, file: `${out}/${id}.jpg`, width: 1440, height: 1100, regions, text: (await page.locator('body').innerText()).slice(0, 18000) });
  console.log(`Captured ${id}: ${path}`);
}
try {
  await go('/login');
  await page.locator('#login-username').fill('demo'); await page.locator('#login-password').fill('demo123');
  await page.locator('button[type=submit]').click(); await page.waitForURL('**/insights'); await page.waitForLoadState('networkidle');
  for (const lang of ['en', 'zh', 'ar']) {
    await page.evaluate(lang => sessionStorage.setItem('ib_lang', lang), lang);
    for (const width of [390, 900, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1100 }); await go('/contracts');
      if (width <= 900) await page.locator('.sidebar-toggle').click();
      const links = page.locator('.app-sidebar__link');
      assert.deepEqual(await links.evaluateAll(els => els.map(el => el.getAttribute('href'))), ['/insights', '/smart-reports', '/planning', '/enforcement', '/exclusions', '/products', '/invoices', '/collection', '/contracts', '/settings']);
      assert.equal(await links.count(), 10);
      assert.equal(await page.locator('#ops-menu, [aria-controls="ops-menu"]').count(), 0);
      assert.equal(await page.locator('.app-sidebar__link[href="/contracts"]').getAttribute('aria-current'), 'page');
      const overflow = await page.locator('.app-sidebar__nav').evaluate(el => ({ scroll: el.scrollWidth, width: el.clientWidth, clipped: [...el.querySelectorAll('a')].some(a => a.scrollWidth > a.clientWidth + 1) }));
      assert.ok(overflow.scroll <= overflow.width + 1 && !overflow.clipped, `${lang} ${width}: ${JSON.stringify(overflow)}`);
      if (width <= 900) { await page.keyboard.press('Escape'); assert.equal(await page.locator('.app-sidebar').isVisible(), false); }
      checks.push({ lang, width, ok: true });
    }
  }
  await page.evaluate(() => sessionStorage.setItem('ib_lang', 'en')); await page.setViewportSize({ width: 1440, height: 1100 });
  const nav = ['.app-sidebar', 'Side navigation / 侧边入口'];
  const head = ['.content h1', 'Page / 当前页面'];
  await capture('I01', '/invoices', [nav, ['#inv_search', 'Search / 搜索'], ['.inv-stats', 'Scope-wide statistics / 范围统计']]);
  const invoice = await page.locator('button[aria-label^="View details:"]').first().innerText();
  await capture('I02', '/collection', [nav, ['.rv-tiles', 'Uncollected / 未收款'], ['#uncollected-list', 'Worklist / 工作清单']]);
  await capture('I03', '/contracts', [nav, ['.rv-tiles', 'Contract totals / 合同汇总'], ['#ct_q', 'Contract search / 合同搜索']]);
  const contract = await page.locator('.content a[href^="/contracts/"]').first().getAttribute('href');
  await capture('I04', `/invoices/${encodeURIComponent(invoice)}`, [head, ['.rp-tabs', 'Record sections / 详情分区'], ['.rp-facts', 'Invoice fields / 发票字段']]);
  await capture('I05', contract, [head, ['#relation', 'Enforcement relationship / 执行关系']]);
  await capture('I06', '/insights', [nav, head, ['.filter-chips', 'Scope / 统计范围']]);
  await capture('I07', '/smart-reports', [nav, head, ['.sr-workspace', 'Report workspace / 报告工作区']]);
  await capture('I08', '/planning', [nav, head]);
  await capture('I09', '/enforcement', [nav, head, ['.rv-tiles', 'Order counts / 执行统计']]);
  const order = await page.locator('.content a[href^="/enforcement-orders/"]').first().getAttribute('href');
  await capture('I10', order, [head, ['.rp-tabs', 'Order sections / 执行单分区']]);
  await capture('I11', '/exclusions', [nav, ['.rv-tiles', 'Exclusion totals / 剔除统计'], ['[aria-label="Exclusions by reason"]', 'Primary reasons / 主原因']]);
  await capture('I12', '/products', [nav, head, ['.prod-grid', 'Products / 产品目录']]);
  const product = await page.locator('.content a[href^="/products/"]').first().getAttribute('href');
  await capture('I13', product, [head]);
  await capture('I14', '/settings/metrics', [nav, head, ['[role="tablist"]', 'Definitions and rules / 定义与规则']]);
  await capture('I15', '/decisions', [head, ['[role="tablist"]', 'Decision lanes / 决策分组']]);
  await go('/collection'); await page.getByRole('button', { name: 'Analyze reasons for noncollection', exact: true }).click();
  await page.getByRole('button', { name: 'View results', exact: true }).click({ timeout: 45000 }); await page.waitForURL('**/analysis/**');
  const analysis = new URL(page.url()).pathname;
  await capture('I16', null, [head]);
  const evidence = await page.evaluate(async () => {
    const headers = { 'Content-Type': 'application/json', 'x-demo-today': '2026-10-29' };
    const request = { scope: { from: '2026-01-01', to: '2026-10-29', amanah: 'all', source: 'all' } };
    const meta = await fetch('/api/meta', { headers }).then(r => r.json());
    const snapshot = await fetch('/api/snapshot', { method: 'POST', headers, body: JSON.stringify(request) }).then(r => r.json());
    const contracts = await fetch('/api/contracts', { method: 'POST', headers, body: JSON.stringify(request) }).then(r => r.json());
    return { meta, snapshot, contracts };
  });
  await writeFile(`${out}/evidence.json`, JSON.stringify({ date: '2026-10-29', checks, errors, shots, evidence }, null, 2));
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(`Verified ${checks.length} navigation layouts, captured ${shots.length} pages.`);
} finally { await browser.close(); }
