// Visual regression evidence; uses the existing demo login and never saves business records.
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href);
const phase = process.argv[2] || 'after';
const out = '.test-build/ui-refresh-20261206';
await mkdir(out, { recursive: true });
const hashes = {};
async function hashTree(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) await hashTree(p);
    else hashes[p] = createHash('sha256').update(await readFile(p)).digest('hex');
  }
}
await hashTree('src'); await hashTree('server'); await hashTree('tests');
await writeFile(`${out}/${phase}-hashes.json`, JSON.stringify(hashes, null, 2));
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ baseURL: 'http://127.0.0.1:3000', viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('/login');
await page.screenshot({ path: `${out}/${phase}-login.png` });
await page.locator('#login-user').fill('demo');
await page.locator('#login-pass').fill('demo123');
await page.locator('button[type=submit]').click();
await page.waitForURL('**/insights**');
await page.locator('main h1').waitFor();
const routes = ['/insights', '/insights?view=reports', '/invoices', '/collection', '/contracts', '/enforcement', '/enforcement?view=orders', '/exclusions', '/planning', '/decisions', '/smart-reports', '/products', '/settings/metrics', '/settings/users', '/settings/roles'];
const results = [];
const detailRoutes = new Set();
async function inspect(route, mode, index) {
  await page.goto(route);
  await page.locator('main h1').waitFor({ timeout: 20000 });
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const result = await page.evaluate(() => {
    const visible = e => !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    const main = document.querySelector('main');
    return {
      title: main.querySelector('h1')?.textContent,
      headings: [...main.querySelectorAll('h1,h2,h3')].map(e => e.textContent),
      actions: [...main.querySelectorAll('button,a,input,select,textarea,summary')].filter(visible).map(e => ({ tag: e.tagName, text: (e.getAttribute('aria-label') || e.textContent || '').trim(), type: e.getAttribute('type'), href: e.getAttribute('href')?.replace(/([?&]access_token=)[^&]+/g, '$1[redacted]') || null, disabled: !!e.disabled })),
      links: [...main.querySelectorAll('a[href]')].map(e => e.getAttribute('href').replace(/([?&]access_token=)[^&]+/g, '$1[redacted]')),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      overflowElements: [...main.querySelectorAll('*')].filter(visible).filter(e => { const r=e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).slice(0, 12).map(e => e.className?.baseVal || e.className || e.tagName),
      textLength: main.innerText.length,
    };
  });
  if (mode === 'desktop-ar-light') {
    for (const pattern of [/^\/invoices\/[^/?]+$/, /^\/contracts\/[^/?]+$/, /^\/enforcement-orders\/[^/?]+$/, /^\/enforcement\/violations\/[^/?]+$/, /^\/planning\/[^/?]+$/, /^\/settings\/metrics\/[^/?]+$/]) {
      const link = result.links.find(l => pattern.test(l));
      if (link) detailRoutes.add(link);
    }
  }
  results.push({ route, mode, ...result });
  if (mode !== 'desktop-ar-light' || ['/insights','/invoices','/planning','/smart-reports','/products','/settings/users'].includes(route)) {
    await page.screenshot({ path: `${out}/${phase}-${mode}-${index}.png`, fullPage: false });
  }
  console.log(`${phase} ${mode} ${route}: ${result.title} overflow=${result.overflow}`);
}
try {
  await page.evaluate(() => { localStorage.setItem('ib_lang', 'ar'); localStorage.setItem('ib_theme', 'light'); sessionStorage.setItem('ib_lang', 'ar'); sessionStorage.setItem('ib_theme', 'light'); });
  for (const [i, route] of routes.entries()) await inspect(route, 'desktop-ar-light', i);
  const details = [...detailRoutes];
  for (const [i, route] of details.entries()) await inspect(route, 'desktop-ar-light', routes.length + i);
  if (phase === 'after') {
    for (const config of [{ width: 390, lang: 'ar', theme: 'light' }, { width: 1440, lang: 'en', theme: 'dark' }]) {
      await page.setViewportSize({ width: config.width, height: 1000 });
      await page.evaluate(({ lang, theme }) => { localStorage.setItem('ib_lang', lang); sessionStorage.setItem('ib_lang', lang); localStorage.setItem('ib_theme', theme); sessionStorage.setItem('ib_theme', theme); }, config);
      for (const [i, route] of [...routes, ...details].entries()) await inspect(route, `${config.width}-${config.lang}-${config.theme}`, i);
    }
  }
} finally {
  await writeFile(`${out}/${phase}-routes.json`, JSON.stringify({ results, errors }, null, 2));
  await browser.close();
}
if (errors.length || results.some(r => r.overflow)) process.exitCode = 1;
