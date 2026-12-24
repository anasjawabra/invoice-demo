// Optional browser checks for the throwaway server started by deployment.test.mjs.
// The fixture runs on loopback, uses memory stores, and never needs staging credentials.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export async function checkRoutes(base, modulePath) {
  assert.equal(new URL(base).hostname, '127.0.0.1');
  const { chromium } = await import(pathToFileURL(modulePath).href);
  const browser = await chromium.launch({ headless: true, channel: process.env.UI_BROWSER_CHANNEL || 'msedge' });
  try {
    const page = await browser.newPage({ baseURL: base, viewport: { width: 1440, height: 940 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin !== base) return;
      if (response.status() >= 400) errors.push(response.status() + ' ' + url.pathname);
      if (/^\/(api|assets|templates|branding|icons|samples)\//.test(url.pathname) && response.headers()['content-type']?.includes('text/html')) {
        errors.push('Unexpected HTML for ' + url.pathname);
      }
    });
    const checkContent = async (selector, route) => {
      await page.locator(selector).first().waitFor({ state: 'attached' });
      assert.equal(await page.locator('main [data-testid=no-permission]').count(), 0, route);
      assert.doesNotMatch(await page.locator('main').innerText(), /الصفحة غير موجودة|Page not found|Unexpected Application Error/);
    };
    const open = async (route, selector, expected = route) => {
      // A fragment-only change has no HTTP response. Reload it to exercise the server fallback too.
      const res = await page.goto(route, { waitUntil: 'domcontentloaded' }) || await page.reload();
      assert.equal(res.status(), 200, route);
      await checkContent(selector, route);
      if (expected) assert.equal(page.url().slice(base.length), expected, route);
      console.log('PASS', route);
    };

    // Begin signed out. The report, including its query, must survive sign-in.
    await page.goto('/reports?r=trends');
    await page.locator('#login-user').fill('demo');
    await page.locator('#login-pass').fill('demo123');
    await page.locator('button[type=submit]').click();
    await page.waitForURL('**/reports?r=trends');
    await checkContent('.sr-report', 'login return');
    await page.reload();
    await checkContent('.sr-report', 'report reload');
    await open('/workspaces', '.iim-workspace');
    const work = await page.locator('.iim-workspaces a').evaluateAll(links => links.map(link => link.getAttribute('href')));
    assert.deepEqual(work.filter(path => path.startsWith('/contracts')), ['/contracts']);
    assert.deepEqual(work.filter(path => path.includes('?analysis=')), ['/workspaces?analysis=overview']);
    const routes = new Set([...work, '/contracts?pick=contract', '/workspaces?analysis=quality', '/decisions', '/invoices', '/invoices?pick=invoice', '/insights-2', '/review', '/review?view=pending',
      '/review?view=completed', '/reports', '/settings/security', '/settings/users', '/settings/roles', '/reference/metrics', '/products']);
    const recordSelectors = {
      '/contracts': 'a[href^="/contracts/"]',
      '/enforcement?view=sanad': 'a[href^="/enforcement-orders/"]',
      '/enforcement?view=eefaa': 'a[href^="/enforcement/violations/"]',
      '/reference/metrics': '.gl-card__link', '/products': '.iim-product-links a'
    };
    const records = [];
    for (const route of routes) {
      const planning = route.startsWith('/planning');
      const selector = planning ? '.pln-page, .pe-overlay' : route === '/assistant' ? '.iim-assistant-page' :
        route === '/reports' ? '.sr-fixed' : route.startsWith('/review') ? '.iim-review .dr-list' : 'main h1, main .system-admin';
      await open(route, selector, planning ? null : route);
      if (planning) {
        assert.match(new URL(page.url()).pathname, /^\/planning\//);
        if (route !== '/planning') {
          const tab = route.includes('targets') ? 'target' : route.split('editorTab=')[1] || 'basics';
          await page.locator('#pe-tab-' + tab + '[aria-selected=true]').waitFor();
        }
      }
      if (route === '/collection' || route === '/invoices') {
        await page.locator('.il-id').first().click();
        await page.waitForURL('**/invoices/**');
        records.push(page.url().slice(base.length));
      }
      if (route === '/workspaces?analysis=quality') {
        await page.locator('.iim-analysis-picker button').click();
        await page.getByRole('button', { name: 'عرض النتائج', exact: true }).first().click({ timeout: 30000 });
        await page.locator('#nc-tab-quality[aria-selected=true]').waitFor();
        records.push(page.url().slice(base.length));
        for (const tab of ['overview', 'reasons', 'priorities', 'quality']) {
          await page.locator('#nc-tab-' + tab).click();
          await page.locator('#nc-panel-' + tab).waitFor();
        }
      }
      if (recordSelectors[route]) {
        const links = page.locator('main ' + recordSelectors[route]);
        await links.first().waitFor({ timeout: 4000 }).catch(() => {});
        const hrefs = await links.evaluateAll(items => items.map(item => item.getAttribute('href')));
        if (hrefs.length) records.push(...(route === '/products' ? hrefs : hrefs.slice(0, 1)));
        else console.log('No linked record in fixture', route);
        if (route === '/contracts' && hrefs.length) {
          await links.first().click();
          await page.locator('.record-dialog[open] .fu-hero h1').waitFor();
          assert.equal(new URL(page.url()).pathname, hrefs[0]);
          await page.keyboard.press('Escape');
          await page.waitForURL('**/contracts');
          assert.equal(await links.first().getAttribute('href'), hrefs[0]);
        }
      }
    }
    assert.ok(records.some(route => route.startsWith('/enforcement-orders/')));
    assert.ok(records.some(route => route.startsWith('/enforcement/violations/')));
    assert.ok(records.some(route => route.startsWith('/contracts/')));
    assert.ok(records.some(route => route.startsWith('/reference/metrics/')));
    assert.ok(records.some(route => route.startsWith('/products/')));
    for (const route of new Set(records)) await open(route, 'main h1');
    for (const [from, to] of [
      ['/decision-room?priority=high', '/decisions?priority=high'], ['/settings/data-sources', '/products'],
      ['/settings/data-quality', '/workspaces?analysis=quality'],
      ['/data-sources', '/products'], ['/metrics', '/reference/metrics'], ['/settings/metrics', '/reference/metrics'],
      ['/smart-reports?r=aging', '/reports?r=aging'], ['/insights?view=fixed&r=monthly', '/reports?r=monthly'],
      ['/dashboard', '/insights-2'], ['/sanad-orders', '/enforcement?view=orders'],
      ['/investment-invoices?pick=invoice', '/invoices?pick=invoice'], ['/review/?view=pending', '/review?view=pending']
    ]) await open(from, 'main h1', to);
    // React Router already decodes route parameters. A literal percent must not cause a second decode.
    await open('/analysis/expired%25result', 'main h1');
    assert.deepEqual(errors, []);
    console.log('Checked ' + routes.size + ' menu URLs and ' + records.length + ' record links.');
  } finally {
    await browser.close();
  }
}
