import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import * as icons from '@hugeicons/core-free-icons';
const { chromium } = await import(process.env.UI_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href : 'playwright');
const out = process.env.UI_ICON_AUDIT_OUTPUT || '.audit-artifacts/2026-11-01-icons';
const baseURL = process.env.UI_AUDIT_URL || 'http://127.0.0.1:4173';
await mkdir(out, { recursive: true });
const geometry = ['d', 'points', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'transform'];
const signature = nodes => JSON.stringify(nodes.map(([tag, attrs]) => [tag, Object.fromEntries(geometry.filter(k => attrs[k] != null).map(k => [k, String(attrs[k])]))]));
const known = [...new Set(Object.values(icons).filter(Array.isArray).map(signature))];
const arrowPath = icons.ArrowDown01Icon[0][1].d;
const calendarPaths = icons.Calendar03Icon.map(([, attrs]) => attrs.d);
const routes = ['/insights', '/planning', '/smart-reports', '/enforcement', '/enforcement?view=eligible', '/enforcement?view=invoices', '/enforcement?view=contracts', '/exclusions', '/products', '/invoices', '/collection', '/contracts', '/decisions', '/settings/metrics', '/settings/metrics?tab=exclusions', '/settings/metrics?tab=formulas', '/settings/metrics?tab=developers', ...['balady-licences', 'balady-accommodation', 'balady-tobacco', 'balady-municipal', 'foras', 'mumtathil', 'alshamel'].map(k => `/products/${k}`), '/contracts/CT-2021-0027', '/invoices/171-408280122952', '/enforcement-orders/EN-6424', '/invoices/icon-audit-missing'];
const language = process.argv.find(a => a.startsWith('--lang='))?.slice(7);
const modes = (process.argv.includes('--quick') ? [{ lang: 'en', theme: 'light', width: 1280 }, { lang: 'ar', theme: 'dark', width: 375 }] : ['en', 'ar', 'zh'].flatMap(lang => ['light', 'dark'].flatMap(theme => [1280, 375].map(width => ({ lang, theme, width }))))).filter(m => !language || m.lang === language);
const results = [], errors = [], failures = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
async function scan(page, mode, state, screenshot = false) {
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(({ known, geometry, arrowPath, calendarPaths }) => {
    const visible = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]'); };
    const describe = e => `${e.tagName}.${typeof e.className === 'string' ? e.className : e.className?.baseVal || ''}`;
    const issues = [], signatures = new Set(known), svg = [...document.querySelectorAll('svg')].filter(visible);
    let approved = 0, dataGraphics = 0, cssIcons = 0;
    for (const slot of [...document.querySelectorAll('.sr-file__ico,.sr-chip--file')].filter(visible)) {
      if (!slot.querySelector('svg.ui-icon,img')) issues.push({ kind: 'file-icon-placeholder', element: describe(slot), value: slot.textContent });
    }
    for (const e of svg) {
      if (e.matches('.ra-trend > svg, .ra-map__svg > svg, .cg-geo__map > svg')) { dataGraphics++; continue; }
      const sig = JSON.stringify([...e.children].map(n => [n.tagName, Object.fromEntries(geometry.filter(k => n.hasAttribute(k)).map(k => [k, n.getAttribute(k)]))]));
      if (!signatures.has(sig)) issues.push({ kind: 'unknown-svg', element: describe(e), svg: e.outerHTML.slice(0, 280) });
      else if (!e.classList.contains('ui-icon') || e.getAttribute('aria-hidden') !== 'true' || e.getAttribute('stroke-width') !== '1.75') issues.push({ kind: 'icon-renderer', element: describe(e) });
      else approved++;
    }
    const pictograms = /[\u2300-\u23ff\u25a0-\u27ff\u{1f000}-\u{1ffff}↺↳]/u;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      if (!visible(n.parentElement) || n.parentElement.closest('script,style,svg,textarea')) continue;
      const value = n.textContent.trim();
      if (pictograms.test(value) || /^[×›‹←→]$/.test(value)) issues.push({ kind: 'character-icon', element: describe(n.parentElement), value: value.slice(0, 120) });
    }
    for (const e of [...document.querySelectorAll('body *')].filter(visible)) {
      for (const pseudo of [null, '::before', '::after']) {
        const s = getComputedStyle(e, pseudo);
        if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
        if (pseudo && (pictograms.test(s.content) || /^['"][›‹×]['"]$/.test(s.content))) issues.push({ kind: 'css-character', element: describe(e), value: s.content });
        for (const value of [s.backgroundImage, s.maskImage]) {
          if (!value?.includes('url(')) continue;
          const decoded = decodeURIComponent(value);
          if (decoded.includes('arrow-down-01.svg') || decoded.includes(arrowPath) || decoded.includes('calendar-03.svg') || calendarPaths.every(d => decoded.includes(d))) cssIcons++;
          else if (decoded.includes('svg')) issues.push({ kind: 'unverified-css-svg', element: describe(e), value: decoded.slice(0, 150) });
        }
      }
    }
    return { title: document.querySelector('h1')?.textContent, approved, dataGraphics, cssIcons, issues, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
  }, { known, geometry, arrowPath, calendarPaths });
  results.push({ ...mode, state, ...result });
  if (screenshot) await page.screenshot({ path: `${out}/${state.replace(/[^a-z0-9]/gi, '_')}-${mode.lang}-${mode.theme}-${mode.width}.png`, fullPage: false });
  return result;
}
async function spa(page, route) {
  await page.evaluate(route => { history.pushState({}, '', route); dispatchEvent(new PopStateEvent('popstate')); }, route);
  await page.waitForTimeout(260);
  await page.locator('main h1').first().waitFor({ timeout: 25000 });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), { timeout: 25000 });
}
try {
  for (const mode of modes) {
    const context = await browser.newContext({ baseURL, viewport: { width: mode.width, height: 950 }, reducedMotion: 'reduce' });
    const page = await context.newPage(); page.setDefaultTimeout(15000);
    await page.addInitScript(mode => { sessionStorage.setItem('ib_lang', mode.lang); sessionStorage.setItem('ib_theme', mode.theme); }, mode);
    page.on('pageerror', e => errors.push({ ...mode, url: page.url(), message: e.message }));
    try {
      await page.goto('/login'); await page.locator('input[autocomplete=username]').waitFor(); await scan(page, mode, 'login');
      await page.locator('input[autocomplete=username]').fill('demo'); await page.locator('input[autocomplete=current-password]').fill('demo123'); await page.locator('button[type=submit]').click();
      await page.waitForURL(/insights/); await page.locator('.rv-tile').first().waitFor({ timeout: 30000 });
      for (const [index, route] of routes.entries()) {
        await spa(page, route).then(() => scan(page, mode, route, ['/insights', '/invoices', '/planning', '/smart-reports'].includes(route)));
        if (index % 10 === 0) console.log(`${mode.lang}/${mode.theme}/${mode.width}: ${index + 1}/${routes.length} routes`);
      }
      if (mode.width === 375) {
        await page.locator('.sidebar-toggle').click(); await page.locator('#app-navigation[open]').waitFor();
        assert.equal(await page.locator('.app-sidebar__close svg.ui-icon').count(), 1);
        await scan(page, mode, 'navigation-open', true); await page.locator('.app-sidebar__close').click();
        await page.locator('.topbar-toggle').click(); await scan(page, mode, 'preferences-open', true);
      }
      await spa(page, '/smart-reports'); await page.locator('#sr-input').fill('revenue report this month'); await page.locator('.sr-composer__btn').click();
      await page.locator('.sr-card').first().waitFor({ timeout: 30000 }); await scan(page, mode, 'generated-report', true);
      if (!process.argv.includes('--production')) {
        await page.goto('/tests/iconography.html'); await page.locator('#document canvas').waitFor({ timeout: 25000 });
        await scan(page, mode, 'component-states', true);
        await page.locator('#document .rp-pdf__bar button').last().click();
        await page.waitForFunction(() => document.querySelector('#document .rp-pdf__bar')?.textContent.includes('2 /'));
        await page.locator('#disclosure summary').click(); await scan(page, mode, 'document-page-2', true);
      }
    } catch (e) { failures.push({ ...mode, url: page.url(), message: e.message }); await page.screenshot({ path: `${out}/failure-${mode.lang}-${mode.theme}-${mode.width}.png` }); }
    await context.close(); console.log(JSON.stringify({ mode, pagesSoFar: results.length, issues: results.filter(r => r.issues.length).length, failures }));
  }
} finally { await browser.close(); }
await writeFile(`${out}/${process.argv.includes('--production') ? 'production-ui' : 'rendered-ui'}.json`, JSON.stringify({ results, errors, failures }, null, 2));
assert.deepEqual(failures, []); assert.deepEqual(errors, []); assert.deepEqual(results.filter(r => r.issues.length), []);
console.log(`Verified ${results.length} rendered states against installed Hugeicons geometry.`);
