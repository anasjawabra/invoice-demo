import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL(process.env.UI_PLAYWRIGHT_MODULE).href);
const out=process.env.UI_REVIEW_OUT||'.test-build/finance-shell-20261207';
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({baseURL:'http://127.0.0.1:3000',viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const checks=[];
async function check(name,fn){await fn();checks.push(name);console.log('PASS',name)}
try {
 await page.goto('/login');
 await page.locator('#login-user').fill('demo');await page.locator('#login-pass').fill('demo123');await page.locator('button[type=submit]').click();
 await page.waitForURL(url=>url.pathname!=='/login');await page.goto('/insights-2');await page.locator('main h1').waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await check('Finance header replaces sidebar',async()=>{assert.equal(await page.locator('#app-sidebar,.sidebar,.sidebar-backdrop').count(),0);assert.equal(await page.locator('.system-header').count(),1);assert.equal(await page.locator('.system-footer').count(),1)});
 await check('Permission-filtered navigation retains every destination',async()=>{const links=await page.locator('.system-footer nav a').evaluateAll(es=>es.map(e=>e.getAttribute('href')));for(const to of ['/insights-2','/collection','/invoices','/enforcement','/exclusions','/contracts','/planning','/reference/metrics','/products','/settings'])assert(links.includes(to),to)});
 await page.screenshot({path:`${out}/desktop-ar-light.png`});
 await check('Collection task navigation opens invoice list',async()=>{await page.locator('#system-navigation a[href="/collection"]').click();await page.locator('.budget-view-links a[href="/invoices"]').click();await page.waitForURL('**/invoices');assert.equal(await page.locator('.budget-view-links a[aria-current="page"]').getAttribute('href'),'/invoices');assert.equal(await page.locator('#system-navigation .is-active').getAttribute('href'),'/collection')});
 await page.screenshot({path:`${out}/invoices-ar-light.png`});
 await check('Existing demo disclosure remains available',async()=>{await page.locator('.hd-demo__btn').click();assert.match(await page.locator('.hd-demo__pop').innerText(),/اصطناعية|Synthetic/);await page.keyboard.press('Escape');assert.equal(await page.locator('.hd-demo__pop').count(),0)});
 await check('Existing account and scope remain available',async()=>{await page.locator('.hd-user__btn').click();assert(await page.locator('[data-testid=user-scope]').isVisible());await page.keyboard.press('Escape')});
 for(const width of [320,390,700,701,768,820,1024,1230,1279,1280,1440,1920]){
   await page.setViewportSize({width,height:1000});await page.goto('/insights-2');await page.locator('main h1').waitFor();
   await check(`No page overflow at ${width}px`,async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)));
   if(width<=700){await check(`Top menu opens and closes at ${width}px`,async()=>{await page.locator('.system-menu-toggle').click();assert(await page.locator('#system-navigation').isVisible());await page.locator('#system-navigation a[href="/products"]').click();await page.waitForURL('**/products');assert.equal(await page.locator('.system-menu-toggle').getAttribute('aria-expanded'),'false')});}
   else {await check(`Desktop tabs stay visible at ${width}px`,async()=>{assert(!await page.locator('.system-menu-toggle').isVisible());assert(await page.locator('#system-navigation').isVisible());const tops=await page.locator('#system-navigation>a').evaluateAll(es=>es.map(e=>Math.round(e.getBoundingClientRect().top)));assert.equal(new Set(tops).size,1,'navigation must stay in a horizontal row')});}
   if([820,1230,1280].includes(width))await page.screenshot({path:`${out}/desktop-${width}-ar.png`});
   if(width===390){await page.goto('/insights-2');await page.locator('main h1').waitFor();await page.screenshot({path:`${out}/mobile-ar-light.png`});await page.locator('.system-menu-toggle').click();await page.screenshot({path:`${out}/mobile-menu-ar-light.png`});await page.keyboard.press('Escape')}
 }
 await check('Finance language action updates IIM locale',async()=>{await page.getByRole('button',{name:'التبديل إلى الإنجليزية',exact:true}).click();assert.equal(await page.locator('html').getAttribute('lang'),'en');assert.equal(await page.locator('html').getAttribute('dir'),'ltr')});
 await check('Finance theme action updates IIM theme',async()=>{await page.locator('.system-icon-button').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')});
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:`${out}/desktop-en-dark.png`});
 for(const width of [701,820,1230,1280]){
   await page.setViewportSize({width,height:1000});
   await check(`English tabs fit at ${width}px`,async()=>{assert(!await page.locator('.system-menu-toggle').isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const tops=await page.locator('#system-navigation>a').evaluateAll(es=>es.map(e=>Math.round(e.getBoundingClientRect().top)));assert.equal(new Set(tops).size,1)});
 }
 await check('Resizing resets the phone menu and same-page selection closes it',async()=>{
   await page.setViewportSize({width:390,height:1000});await page.locator('.system-menu-toggle').click();
   await page.setViewportSize({width:820,height:1000});assert.equal(await page.locator('.system-menu-toggle').getAttribute('aria-expanded'),'false');
   await page.setViewportSize({width:390,height:1000});assert(!await page.locator('#system-navigation').isVisible());
   await page.locator('.system-menu-toggle').click();await page.locator('#system-navigation a[href="/insights-2"]').click();assert(!await page.locator('#system-navigation').isVisible());
 });
 await check('Account logout still returns to login',async()=>{await page.locator('.hd-user__btn').click();await page.getByRole('menuitem',{name:/Log out|Sign out/}).click();await page.waitForURL('**/login')});
 assert.deepEqual(errors,[]);
} finally {await fs.writeFile(`${out}/interaction-checks.json`,JSON.stringify({checks,errors},null,2));await browser.close()}
