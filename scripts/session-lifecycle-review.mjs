// Run against an isolated fixture on port 3112: save, restart the service, restart, then logged-out. Uses only .test-build/session-current data.
import { chromium } from '../.test-build/ui-deps/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const phase = process.argv[2] || 'save', baseURL = 'http://127.0.0.1:3112';
const context = await chromium.launchPersistentContext('.test-build/session-current/browser-profile', { channel:'msedge', headless:true, baseURL, viewport:{width:1440,height:1000} });
const page = context.pages()[0] || await context.newPage(), checks=[], errors=[];
page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(60000);page.on('pageerror',e=>errors.push(e.message));
const report = async () => { assert.deepEqual(errors,[]); await writeFile(`.test-build/session-current/ui-${phase}.json`,JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({checks,errors},null,2)); };
async function settings() { await page.goto('/settings/security'); await page.locator('#security-idleMinutes').waitFor(); }
async function save(session, idle, tabOnly) {
 await page.locator('#security-sessionMinutes').fill(String(session)); await page.locator('#security-idleMinutes').fill(String(idle));
 await page.getByRole('checkbox',{name:'حفظ تسجيل الدخول لهذه النافذة فقط',exact:true}).setChecked(tabOnly);
 await page.locator('input[autocomplete="current-password"][required]').fill('demo123');
 const response=page.waitForResponse(r=>r.url().endsWith('/api/admin/security')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'حفظ إعدادات الأمان',exact:true}).click(); assert.equal((await response).status(),200);
 await page.getByText('تم حفظ إعدادات الأمان. الجلسات الأخرى أغلقت لتطبيق التغييرات.',{exact:true}).waitFor();
}
async function login() {
 const res=await context.request.post('/api/auth/login',{data:{username:'demo',password:'demo123'}});assert.equal(res.status(),200);
 const auth=await res.json();await page.goto('/login');await page.evaluate(a=>sessionStorage.setItem('ib_auth',JSON.stringify(a)),auth);await settings();
}
try {
 if(phase==='save') {
  await login();
  for(const id of ['sessionMinutes','idleMinutes']) assert.equal(await page.locator(`#security-${id}`).getAttribute('max'),null);
  await save(480,480,true);await settings();assert.equal(await page.locator('#security-idleMinutes').inputValue(),'480');
  await page.locator('#security-sessionMinutes').scrollIntoViewIfNeeded();await page.screenshot({path:'.test-build/session-current/settings-480.png'});
  checks.push('Actual settings form accepts and persists 480/480, without native max validation');
  await save(10080,1440,false);await settings();assert.equal(await page.locator('#security-sessionMinutes').inputValue(),'10080');assert.equal(await page.locator('#security-idleMinutes').inputValue(),'1440');
  assert(await page.evaluate(()=>!!localStorage.getItem('ib_auth')));checks.push('Durations above 480/30 save through the UI and persistent sign-in is stored');
 } else if(phase==='restart') {
  await settings();assert.equal(await page.locator('#security-sessionMinutes').inputValue(),'10080');assert.equal(await page.locator('#security-idleMinutes').inputValue(),'1440');
  checks.push('A fresh browser process after service restart restores sign-in and saved durations');
  // A locally stale deadline must ask the server, never revoke the valid session.
  let staleOnce=true, heartbeats=0, logouts=0, releaseFirst;
  const gate=new Promise(resolve=>{releaseFirst=resolve;});
  await page.route('**/api/auth/me',async route=>{const r=await route.fetch();const j=await r.json();if(staleOnce){staleOnce=false;j.session={...j.session,serverNow:Date.now(),expiresAt:Date.now()+800,idleUntil:Date.now()+800};}await route.fulfill({response:r,json:j});});
  await page.route('**/api/auth/activity',async route=>{heartbeats++;if(heartbeats===1)await gate;await route.continue();});
  page.on('request',r=>{if(r.url().endsWith('/api/auth/logout'))logouts++;});
  await page.reload();await page.locator('#security-idleMinutes').waitFor();
  await page.keyboard.press('ArrowDown');await page.waitForFunction(()=>document.querySelector('.iim-session-warning'));
  await page.waitForTimeout(1500);await page.keyboard.press('ArrowUp');assert.equal(logouts,0);assert(!page.url().includes('/login'));
  releaseFirst();await page.waitForTimeout(6500);assert(heartbeats>=2,'activity during delayed heartbeat remains pending');assert.equal(logouts,0);
  await page.unroute('**/api/auth/me');await page.unroute('**/api/auth/activity');
  checks.push('A stale local expiry never logs out; trusted activity during a delayed renewal is not lost');
  // Tab-only policy must clear persistent storage and prevent a new independent tab inheriting login.
  await save(480,480,true);assert.equal(await page.evaluate(()=>localStorage.getItem('ib_auth')),null);
  const newTab=await context.newPage();await newTab.goto('/settings/security');await newTab.waitForURL('**/login**');await newTab.close();
  checks.push('Tab-only policy removes persistent credentials; a fresh tab requires sign-in');
  await save(480,480,false);const token=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('ib_auth')).token);
  let fail=true;await page.route('**/api/auth/logout',async route=>{if(fail)await route.fulfill({status:503,json:{error:'fixture_network_failure'}});else await route.continue();});
  await page.locator('.hd-user__btn').click();await page.getByRole('menuitem',{name:'تسجيل الخروج',exact:true}).click();
  await page.getByText('تعذر تأكيد تسجيل الخروج من الخادم. تحقق من الاتصال وأعد المحاولة.',{exact:true}).waitFor();assert(!page.url().includes('/login'));
  assert(await page.evaluate(()=>!!localStorage.getItem('ib_auth')));fail=false;await page.getByRole('button',{name:'إعادة محاولة الخروج',exact:true}).click();await page.waitForURL('**/login**');
  assert(await page.evaluate(()=>!localStorage.getItem('ib_auth')&&!sessionStorage.getItem('ib_auth')));
  assert.equal((await context.request.get('/api/auth/me',{headers:{Authorization:`Bearer ${token}`}})).status(),401);
  checks.push('Failed logout is visible and retryable; confirmed logout clears both stores and revokes replay');
 } else {
  await page.goto('/settings/security');await page.waitForURL('**/login**');assert.equal(await page.evaluate(()=>localStorage.getItem('ib_auth')),null);
  checks.push('Closing and reopening the browser after explicit logout cannot restore the session');
 }
 await report();
} finally {await context.close();}
