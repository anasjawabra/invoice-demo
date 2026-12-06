// Run against the development service with an isolated browser profile.
// UI_PLAYWRIGHT_MODULE may point to an existing Playwright installation.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const modulePath = process.env.UI_PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright');
const out = process.env.UI_AUDIT_OUTPUT || resolve('.test-build/pdf-ui');
const baseURL = process.env.UI_AUDIT_URL || 'http://127.0.0.1:4173';
const quick = process.argv.includes('--quick');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = []; const errors = []; const accessibility = []; const generated = [];
const routes = quick ? ['/insights', '/planning', '/invoices', '/enforcement', '/smart-reports'] : ['/insights', '/planning', '/enforcement', '/exclusions', '/products', '/invoices', '/collection', '/contracts', '/risk', '/settings/data-sources', '/settings/data-quality', '/settings/metrics', '/smart-reports'];
try {
  for (const width of (quick ? [375, 1440] : [375, 768, 1280, 1440])) {
    const modes = quick ? [{ lang: 'ar', theme: 'light' }] : [{ lang: 'en', theme: 'light' }, { lang: 'ar', theme: 'light' }, ...([375, 1440].includes(width) ? [{ lang: 'ar', theme: 'dark' }] : [])];
    for (const { lang, theme } of modes) {
      const context = await browser.newContext({ baseURL, viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push({ width, lang, message: e.message, stack: e.stack?.slice(0, 1100) }));
      await page.addInitScript(({ lang, theme }) => { sessionStorage.setItem('ib_lang', lang); sessionStorage.setItem('ib_theme', theme); }, { lang, theme });
      await page.goto('/login');
      await page.locator('input[autocomplete="username"]').fill('demo');
      await page.locator('input[autocomplete="current-password"]').fill('demo123');
      await page.screenshot({ path: `${out}/login-${lang}-${theme}-${width}.png`, fullPage: true });
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(/insights/, { waitUntil: 'domcontentloaded' });
      const contextRoutes = [...routes];
      for (const route of contextRoutes) {
        await page.goto(route);
        await page.waitForTimeout(800);
        await page.evaluate(() => document.fonts.ready);
        try { await page.locator('h1').first().waitFor({ state: 'visible', timeout: 20000 }); }
        catch {
          const failure = { width, lang, route, url: page.url(), text: (await page.locator('body').innerText()).slice(0, 900), errors: [...errors] };
          console.error(JSON.stringify(failure));
          await page.screenshot({ path: `${out}/failure-${lang}-${width}.png`, fullPage: true });
          results.push({ ...failure, failed: true });
          continue;
        }
        const data = await page.evaluate(() => {
          const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return !e.closest('.is-stacked thead,.sr-only,[hidden]') && r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.clip !== 'rect(0px, 0px, 0px, 0px)'; };
          const controls = [...document.querySelectorAll('button,input:not([type=hidden]),select,textarea,a[href]')].filter(visible);
          const overflow = [...document.querySelectorAll('main *')].filter(visible).filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).slice(0, 8).map((e) => ({ tag: e.tagName, cls: typeof e.className === 'string' ? e.className : '', text: e.textContent?.slice(0, 45) }));
          const unnamed = controls.filter((e) => !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.textContent?.trim() && !e.labels?.length && !e.getAttribute('title')).map((e) => ({ tag: e.tagName, cls: e.className }));
          const headline = [...document.querySelectorAll('.rv-tiles--headline .rv-tile')].map((e) => Math.round(e.getBoundingClientRect().top));
          return { path: location.pathname + location.search, overflow, unnamed, headline, fontsLoaded: document.fonts.check(document.documentElement.lang === 'ar' ? '16px "IBM Plex Sans Arabic"' : '16px "IBM Plex Sans"'), h1: document.querySelector('h1')?.textContent, canvases: [...document.querySelectorAll('canvas')].map((c) => ({ w: c.clientWidth, h: c.clientHeight, label: c.getAttribute('aria-label') || c.parentElement.getAttribute('aria-label') })) };
        });
        results.push({ width, lang, theme, ...data });
        if (['/insights', '/planning', '/enforcement', '/invoices', '/smart-reports'].includes(route)) await page.screenshot({ path: `${out}/${route.split('?')[0].slice(1)}-${lang}-${theme}-${width}.png`, fullPage: false });
        if (!quick && ['/invoices', '/contracts', '/enforcement', '/products'].includes(route)) {
          const pattern = route === '/enforcement' ? '/enforcement-orders/' : `${route}/`;
          let detail = await page.locator(`a[href^="${pattern}"]`).first().getAttribute('href').catch(() => null);
          if (route === '/invoices') {
            const invoiceId = await page.locator('.row-clickable .rv-link').first().textContent().catch(() => null);
            if (invoiceId) detail = `/invoices/${encodeURIComponent(invoiceId.trim())}`;
          }
          if (detail && !contextRoutes.includes(detail)) contextRoutes.push(detail);
        }
        if (!quick && width === 1440 && ['/insights', '/planning', '/smart-reports'].includes(route)) {
          await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
          const violations = await page.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })).violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 4).map((n) => n.target) })));
          accessibility.push({ width, lang, theme, route, violations });
        }
        if (!quick && route === '/smart-reports' && theme === 'light' && [375, 1440].includes(width)) {
          await page.locator('#sr-input').fill(lang === 'ar' ? 'تقرير الإيرادات هذا الشهر' : 'revenue report this month');
          await page.locator('.sr-composer__btn').click();
          const shown = await page.locator('.sr-card').first().waitFor({ state: 'visible', timeout: 25000 }).then(() => true).catch(() => false);
          if (shown) await page.locator('.sr-card').first().scrollIntoViewIfNeeded();
          generated.push({ width, lang, shown, text: (await page.locator('.sr-thread').innerText().catch(() => '')).slice(-300) });
          await page.screenshot({ path: `${out}/report-generated-${lang}-${width}.png`, fullPage: false });
        }
      }
      await context.close();
    }
  }
} finally { await browser.close(); }
await writeFile(`${out}/report.json`, JSON.stringify({ results, errors, accessibility, generated }, null, 2));
console.log(JSON.stringify({ pages: results.length, failures: results.filter((r) => r.failed), overflow: results.filter((r) => r.overflow?.length), unnamed: results.filter((r) => r.unnamed?.length), errors, accessibility: accessibility.filter((r) => r.violations.length), generated, output: out }, null, 2));
if (errors.length || results.some((r) => r.failed || r.overflow?.length || r.unnamed?.length || !r.fontsLoaded) || accessibility.some((r) => r.violations.length) || generated.some((r) => !r.shown)) process.exitCode = 1;
