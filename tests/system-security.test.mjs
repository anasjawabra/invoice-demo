process.env.IIM_ADMINISTRATION_MODE = 'live'; // Isolated fixture: exercise staging administration.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resetForTests, getDb, authenticate, setClockForTests, reloadFromDisk, issueToken } from '../server/identity/index.js';
import { persist, commit, signingSecret } from '../server/identity/store.js';
import { signToken, verifyToken } from '../server/identity/crypto.js';
import { handleIdentityRoute } from '../server/adminApi.js';
import { configureSecurityForTests } from '../server/security/service.js';
import { createLoginSecurity } from '../server/security/login-security.js';
import { totp } from '../server/security/totp-security.js';

let time, messages, checks = 0;
function fresh(file = ':memory:') {
  resetForTests(file); time = Date.now(); setClockForTests(() => time); messages = [];
  configureSecurityForTests({ deliver: async m => messages.push(m), encryptionKey: Buffer.alloc(32, 7), validateCaptcha: async token => ({ success: token === 'verified', hostname: 'localhost', action: 'login-security' }) });
}
async function call(method, route, body, token) {
  const req = { method, headers: { host: 'localhost', ...(token ? { authorization: `Bearer ${token}` } : {}) }, socket: { remoteAddress: 'test' } };
  let result;
  const res = { writeHead(status) { this.status = status; }, end(text) { result = { status: this.status, ...JSON.parse(text) }; } };
  await handleIdentityRoute(req, res, route, body);
  return result;
}
const login = (name = 'demo', password = 'demo123') => call('POST', '/auth/login', { username: name, password });
const me = token => call('GET', '/auth/me', null, token);
const settings = token => call('GET', '/admin/security', null, token);
const save = (token, patch = {}, extra = {}) => settings(token).then(s => call('POST', '/admin/security', { revision: s.revision, settings: { ...s.settings, ...patch }, currentPassword: 'demo123', ...extra }, token));
async function check(name, fn) { await fn(); console.log('PASS', name); checks++; }

await check('settings require permission; read-only roles cannot write; no secrets in public status', async () => {
  fresh(); const admin = await login(), auditor = await login('auditor');
  assert.equal((await settings()).status, 401);
  assert.equal((await settings(auditor.token)).status, 200);
  assert.equal((await save(auditor.token)).error, 'read_only_role');
  const db = getDb(); db.roles.find(r => r.id === 'role-auditor').modules = ['metrics']; commit();
  assert.equal((await settings(auditor.token)).status, 403);
  const publicState = await call('GET', '/auth/status');
  assert.equal(publicState.security.sessionMinutes, 480);
  assert(!JSON.stringify(publicState).includes('smtp'));
  assert.equal((await settings(admin.token)).settings.idleMinutes, 15);
});
await check('invalid values, wrong password and stale revision never change settings or revoke peers', async () => {
  fresh(); const a = await login(), b = await login();
  for (const patch of [{ sessionMinutes: 0 }, { idleMinutes: -1 }, { sessionMinutes: Number.MAX_SAFE_INTEGER }, { idleMinutes: 1.5 }, { sessionMinutes: 'not-a-number' }]) assert.equal((await save(a.token, patch)).status, 400);
  assert.equal((await save(a.token, {}, { currentPassword: 'wrong' })).error, 'current-password-invalid');
  assert.equal((await save(a.token, {}, { revision: 99 })).error, 'stale-revision');
  assert.equal((await settings(a.token)).revision, 0); assert.equal((await me(b.token)).status, 200);
  assert.equal((await save(a.token, { sessionMinutes: 60, idleMinutes: 5 })).status, 200);
  assert.equal((await me(a.token)).status, 200); assert.equal((await me(b.token)).status, 401);
  assert.equal((await settings(a.token)).settings.sessionMinutes, 60);
});
await check('background reads do not renew inactivity; trusted activity renews both configured deadlines', async () => {
  fresh(); const a = await login(); await save(a.token, { sessionMinutes: 5, idleMinutes: 1 });
  time += 59000; assert.equal((await me(a.token)).status, 200);
  time += 1000; assert.equal((await me(a.token)).status, 401);
  assert.equal((await call('POST', '/auth/activity', {}, a.token)).status, 401);
  const b = await login(), start = time;
  for (let i = 0; i < 10; i++) { time += 50000; const r = await call('POST', '/auth/activity', {}, b.token); assert.equal(r.status, 200); assert.equal(r.session.expiresAt, time + 300000); assert.equal(r.session.createdAt, start); }
  time += 60000; assert.equal((await me(b.token)).status, 401);
});
await check('Finance duration settings have no 30/480 ceiling and the earlier rolling deadline applies', async () => {
  fresh(); const a = await login();
  for (const patch of [{sessionMinutes:480,idleMinutes:480},{sessionMinutes:10080,idleMinutes:1440},{sessionMinutes:1,idleMinutes:2}]) {
    assert.equal((await save(a.token,patch)).status,200);
    const actual=await settings(a.token);assert.equal(actual.settings.sessionMinutes,patch.sessionMinutes);assert.equal(actual.settings.idleMinutes,patch.idleMinutes);
  }
  time+=59000;assert.equal((await call('POST','/auth/activity',{},a.token)).status,200);
  time+=59000;assert.equal((await me(a.token)).status,200);
  time+=1000;assert.equal((await me(a.token)).status,401);
});
await check('logout revokes only its session and cannot be replayed', async () => {
  fresh(); const a = await login(), b = await login();
  assert.notEqual(a.token, b.token);
  assert.equal((await call('POST', '/auth/logout', {}, a.token)).status, 200);
  assert.equal((await me(a.token)).status, 401); assert.equal((await me(b.token)).status, 200);
});
await check('existing signed sessions upgrade without the old fixed expiry; missing and revoked records stay rejected', async () => {
  fresh(); const a = await login();
  await save(a.token, { sessionMinutes: 10080, idleMinutes: 1440 });
  const payload = verifyToken(signingSecret(), a.token, time, { serverSession: true });
  const legacy = signToken(signingSecret(), { ...payload, exp: time + 480 * 60000 });
  getDb().sessions[payload.sid].absoluteExpiresAt = time + 480 * 60000; persist();
  time += 9 * 3600000;
  assert.equal(verifyToken(signingSecret(), legacy, time), null, 'plain token verification still enforces exp');
  assert.equal((await call('POST', '/auth/activity', {}, legacy)).status, 200, 'live server record controls upgraded session');
  const missing = signToken(signingSecret(), { ...payload, sid: 'missing-session', exp: time + 60000 });
  assert.equal((await me(missing)).status, 401);
  assert.equal((await call('POST', '/auth/logout', {}, legacy)).status, 200);
  assert.equal((await me(legacy)).status, 401); assert.equal((await me(a.token)).status, 401);
  const unbacked = signToken(signingSecret(), { uid: payload.uid, tv: payload.tv, exp: time - 1 });
  assert.equal((await me(unbacked)).status, 401);
});
await check('policy and session deadlines survive identity service reload', async () => {
  const file = path.resolve('.test-build/system-settings/test-identity.json'); fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.unlinkSync(file);
  fresh(file); const a = await login(); await save(a.token, { sessionMinutes: 40, idleMinutes: 2, browserSession: false });
  const before = await me(a.token); reloadFromDisk();
  const after = await me(a.token); assert.equal(after.status, 200); assert.deepEqual(after.session, before.session);
  assert.equal((await settings(a.token)).settings.sessionMinutes, 40);
  time += 120000; assert.equal((await me(a.token)).status, 401);
  const b = await login(); assert.equal((await me(b.token)).status, 200);
  assert.equal((await call('POST', '/auth/logout', {}, b.token)).status, 200);
  reloadFromDisk(); assert.equal((await me(b.token)).status, 401, 'restart cannot resurrect a revoked session');
});
const mailPatch = { smtpHost: 'smtp.example.test', smtpUser: 'test@example.test', smtpFrom: 'test@example.test', smtpPassword: 'synthetic-mail-secret' };
await check('email OTP is encrypted, single-use, attempt-limited and required before sign-in', async () => {
  fresh(); const a = await login();
  assert.equal((await save(a.token, { ...mailPatch, otpEnabled: true })).error, 'user-email-required');
  for (const u of getDb().users) u.email = `${u.username}@example.test`;
  const saved = await save(a.token, { ...mailPatch, otpEnabled: true }); assert.equal(saved.status, 200);
  assert(!JSON.stringify(saved).includes('synthetic-mail-secret')); assert(!JSON.stringify(getDb()).includes('synthetic-mail-secret'));
  const challenge = await login(); assert(challenge.otpRequired); assert(!challenge.token);
  assert.equal((await call('POST', '/auth/otp/resend', { challengeId: challenge.challengeId })).error, 'resend-too-soon');
  const code = messages.at(-1).code;
  const verified = await call('POST', '/auth/otp/verify', { challengeId: challenge.challengeId, code }); assert(verified.token);
  assert.equal((await call('POST', '/auth/otp/verify', { challengeId: challenge.challengeId, code })).error, 'invalid-code');
  time += 61000; const next = await login(); const nextCode = messages.at(-1).code;
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/auth/otp/verify', { challengeId: next.challengeId, code: 'wrong' })).error, 'invalid-code');
  assert.equal((await call('POST', '/auth/otp/verify', { challengeId: next.challengeId, code: nextCode })).error, 'invalid-code');
});
await check('password recovery invalidates old sessions; unknown emails get the same response shape', async () => {
  fresh(); const a = await login(); getDb().users[0].email = 'demo@example.test';
  assert.equal((await save(a.token, { ...mailPatch, resetEnabled: true })).status, 200);
  const real = await call('POST', '/auth/reset/request', { email: 'demo@example.test' });
  const fake = await call('POST', '/auth/reset/request', { email: 'unknown@example.test' });
  assert.deepEqual(Object.keys(real).sort(), Object.keys(fake).sort());
  const result = await call('POST', '/auth/reset/confirm', { challengeId: real.challengeId, code: messages.at(-1).code, password: 'Updated-password-1234' });
  assert.equal(result.status, 200); assert.equal((await me(a.token)).status, 401);
  assert.equal((await login()).status, 401); assert((await login('demo', 'Updated-password-1234')).token);
});
await check('CAPTCHA is checked server-side before saving and at login; failures keep old settings', async () => {
  fresh(); const a = await login(), b = await login();
  const patch = { captchaEnabled: true, captchaSiteKey: 'real-site', captchaSecret: 'synthetic-secret' };
  assert.equal((await save(a.token, patch)).error, 'captcha-required'); assert.equal((await me(b.token)).status, 200);
  assert.equal((await save(a.token, patch, { captchaToken: 'verified' })).status, 200);
  assert.equal((await login()).error, 'captcha-required');
  assert((await call('POST', '/auth/login', { username: 'demo', password: 'demo123', captchaToken: 'verified' })).token);
});
await check('all security administrators enroll before enforcement; TOTP and recovery codes cannot replay', async () => {
  fresh(); const a = await login();
  assert.equal((await save(a.token, { adminTotpRequired: true })).error, 'admin-enrollment-required');
  let secret, recovery;
  for (const [name, password] of [['demo','demo123'],['admin','admin']]) {
    const user = await login(name, password);
    const e = await call('POST', '/admin/totp/enroll', { currentPassword: password }, user.token);
    assert(e.secret); if (name === 'demo') secret = e.secret;
    const c = await call('POST', '/admin/totp/enroll/confirm', { challengeId: e.challengeId, code: totp(e.secret, time) }, user.token);
    assert.equal(c.recoveryCodes.length, 8); if (name === 'demo') recovery = c.recoveryCodes;
  }
  time += 30000;
  assert.equal((await save(a.token, { adminTotpRequired: true }, { totpCode: totp(secret, time) })).status, 200);
  assert.equal((await me(issueToken(getDb().users.find(u => u.username === 'demo')))).status, 401, 'a session without verified MFA cannot open protected APIs');
  const challenge = await login(); assert(challenge.totpRequired); assert(!challenge.token);
  assert.equal((await call('POST', '/auth/totp/verify', { challengeId: challenge.challengeId, code: totp(secret, time) })).error, 'invalid-code');
  time += 30000;
  const verified = await call('POST', '/auth/totp/verify', { challengeId: challenge.challengeId, code: totp(secret, time) }); assert(verified.token);
  const next = await login(); assert((await call('POST', '/auth/totp/verify', { challengeId: next.challengeId, code: recovery[0] })).token);
  const again = await login(); assert.equal((await call('POST', '/auth/totp/verify', { challengeId: again.challengeId, code: recovery[0] })).error, 'invalid-code');
  assert(!JSON.stringify(await settings(verified.token)).includes(secret));
});
await check('local secret encryption survives service recreation without returning plaintext', async () => {
  // A Windows-protected test key belongs to the user that created it. Share it only within this run.
  const dir = fs.mkdtempSync(path.resolve('.test-build/encryption-fixture-'));
  try {
    const file = path.join(dir, 'identity');
    const first = createLoginSecurity(file), encrypted = await first.seal('synthetic-test-only');
    assert(!encrypted.includes('synthetic-test-only'));
    const second = createLoginSecurity(file);
    assert.equal(await second.unseal(encrypted), 'synthetic-test-only');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
setClockForTests(null);
console.log(`${checks} security integration groups passed; external mail and CAPTCHA were simulated.`);
