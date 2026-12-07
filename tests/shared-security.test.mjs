// Two independently bundled API processes, one encrypted Redis REST contract fixture.
// No real infrastructure, email delivery or user data is used.
import assert from 'node:assert/strict';
import http from 'node:http';
import { fork, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { once } from 'node:events';
import { build } from 'esbuild';
import { COMMIT, UNLOCK } from '../server/identity/shared-store.js';
import { totp } from '../server/security/totp-security.js';
import { protectRestoredKey } from '../server/security/secret-key.js';

const values = new Map(), expiries = new Map(); let unavailable = false, loseLease = false;
const read = key => { if ((expiries.get(key) || Infinity) <= Date.now()) { values.delete(key); expiries.delete(key); } return values.get(key) ?? null; };
const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  if (unavailable) { res.writeHead(503); res.end('{}'); return; }
  assert.equal(req.headers.authorization, 'Bearer synthetic-rest-token');
  const [command, ...args] = JSON.parse(Buffer.concat(chunks).toString()); let result;
  if (command === 'SET') {
    const [key, value, nx, px, ttl] = args; assert.equal(nx, 'NX'); assert.equal(px, 'PX');
    if (read(key) !== null) result = null;
    else { values.set(key, value); expiries.set(key, Date.now() + ttl); result = 'OK'; }
  } else if (command === 'GET') result = read(args[0]);
  else if (command === 'EVAL') {
    const [script, count, lock, ...rest] = args;
    assert([COMMIT, UNLOCK].includes(script), 'only the documented atomic commit/unlock scripts');
    if (script === COMMIT) {
      assert.equal(count, 2); const [document, owner, value] = rest;
      if (loseLease) { values.delete(lock); loseLease = false; }
      if (read(lock) !== owner) result = 0;
      else { values.set(document, value); values.delete(lock); result = 1; }
    } else {
      assert.equal(count, 1); const [owner] = rest;
      result = read(lock) === owner ? Number(values.delete(lock)) : 0;
    }
  } else throw Error('Unexpected fixture command');
  res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ result }));
});
server.listen(0, '127.0.0.1'); await once(server, 'listening');
const endpoint = `http://127.0.0.1:${server.address().port}`;
await build({ entryPoints: ['tests/fixtures/security-worker.mjs'], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: '.test-build/security-fixes/worker.mjs', logLevel: 'error' });
let clock = Date.now(), sequence = 0, checks = 0;
const mail = [], pending = new Map(), children = [];
function worker() {
  const child = fork('.test-build/security-fixes/worker.mjs', { silent: true, env: { ...process.env, VERCEL: '1', IIM_ADMINISTRATION_MODE: 'live', IIM_REDIS_REST_URL: endpoint, IIM_REDIS_REST_TOKEN: 'synthetic-rest-token', IIM_SECURITY_KEY: Buffer.alloc(32, 3).toString('base64'), IIM_IDENTITY_NAMESPACE: 'security-regression' } });
  children.push(child);
  child.on('message', msg => { if (msg.mail) { mail.push(msg.mail); return; } const p = pending.get(msg.id); if (!p) return; pending.delete(msg.id); clearTimeout(p.timer); msg.error ? p.reject(Error(msg.error)) : p.resolve(msg.result); });
  child.stderr.on('data', data => { if (data.toString().includes('Error')) console.error(data.toString()); });
  return child;
}
const A = worker(), B = worker();
function call(child, method, path, body, token) {
  return new Promise((resolve, reject) => {
    const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(Error(`Request timed out: ${method} ${path}`)); }, 40000);
    pending.set(id, { resolve, reject, timer }); child.send({ id, method, path, body, token, now: clock });
  });
}
const login = (child, username = 'demo', password = 'demo123') => call(child, 'POST', '/auth/login', { username, password });
const me = (child, token) => call(child, 'GET', '/auth/me', null, token);
const check = async (name, fn) => { await fn(); checks++; console.log('PASS', name); };
let owner;
try {
  await check('one-time migration preserves existing records and rotates encrypted secrets without overwriting either store', async () => {
    const oldKey = randomBytes(32), newKey = Buffer.alloc(32, 3);
    const seal = value => { const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', oldKey, iv); const data = Buffer.concat([cipher.update(value), cipher.final()]); return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64'); };
    const open = raw => { const b = Buffer.from(raw, 'base64'), cipher = createDecipheriv('aes-256-gcm', newKey, b.subarray(0, 12)); cipher.setAuthTag(b.subarray(12, 28)); return Buffer.concat([cipher.update(b.subarray(28)), cipher.final()]).toString(); };
    const original = { schemaVersion: 3, secret: 'existing-signing-secret', users: [{ id: 'existing-admin', credential: 'existing-hash', scope: { all: false, amanahs: ['Riyadh Amanah'] }, mfa: { secret: seal('existing-totp-secret'), recovery: ['existing-recovery-hash'] } }], roles: [{ id: 'existing-role', modules: ['users', 'metrics'] }], sessions: { existing: { userId: 'existing-admin' } }, audit: [{ id: 'existing-audit' }], security: { smtpPasswordEncrypted: seal('existing-smtp-password'), captchaSecretEncrypted: seal('existing-captcha-secret') } };
    const source = resolve(`.test-build/security-fixes/migration-${Date.now()}.json`), sourceText = JSON.stringify(original);
    await writeFile(source, sourceText); await protectRestoredKey(source + '.key', oldKey);
    await build({ entryPoints: ['scripts/migrate-shared-identity.mjs'], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: '.test-build/security-fixes/migrate.mjs', logLevel: 'error' });
    const args = ['.test-build/security-fixes/migrate.mjs'], options = { env: { ...process.env, IIM_IDENTITY_FILE: source, IIM_REDIS_REST_URL: endpoint, IIM_REDIS_REST_TOKEN: 'synthetic-rest-token', IIM_SECURITY_KEY: newKey.toString('base64'), IIM_IDENTITY_NAMESPACE: 'security-migration' }, windowsHide: true };
    await promisify(execFile)(process.execPath, args, options);
    const encrypted = values.get('{security-migration}:identity'), migrated = JSON.parse(open(encrypted));
    assert.equal(open(migrated.users[0].mfa.secret), 'existing-totp-secret');
    assert.equal(open(migrated.security.smtpPasswordEncrypted), 'existing-smtp-password');
    assert.equal(open(migrated.security.captchaSecretEncrypted), 'existing-captcha-secret');
    migrated.users[0].mfa.secret = original.users[0].mfa.secret; migrated.security = original.security;
    assert.deepEqual(migrated, original); assert.equal(await readFile(source, 'utf8'), sourceText);
    await assert.rejects(promisify(execFile)(process.execPath, args, options), /migration refused/);
    assert.equal(values.get('{security-migration}:identity'), encrypted); assert.equal(await readFile(source, 'utf8'), sourceText);
  });
  assert.equal((await login(A)).status, 503, 'an uninitialised staging store must not silently seed demo users');
  await call(A, 'INITIALISE_FIXTURE', '/');
  await check('sessions cross processes; concurrent sign-ins survive; logout is visible everywhere', async () => {
    const first = await login(A); assert.equal(first.status, 200); owner = first.json.token;
    assert.equal((await me(B, owner)).status, 200);
    const peers = await Promise.all([login(A), login(B)]);
    for (const p of peers) { assert.equal(p.status, 200); assert.equal((await me(A, p.json.token)).status, 200); assert.equal((await me(B, p.json.token)).status, 200); }
    assert.equal((await call(B, 'POST', '/auth/logout', {}, peers[0].json.token)).status, 200);
    assert.equal((await me(A, peers[0].json.token)).status, 401);
    assert.equal((await me(A, peers[1].json.token)).status, 200);
    const active = await call(B, 'POST', '/auth/activity', {}, owner); assert.equal(active.status, 200);
    assert.equal((await me(A, owner)).json.session.idleUntil, active.json.session.idleUntil);
    const encrypted = values.get('{security-regression}:identity');
    assert(encrypted && !encrypted.includes('usr-demo') && !encrypted.includes('credential'));
  });
  await check('uncapped rolling sessions survive the original eight-hour/week limit across API processes', async () => {
    const s = (await call(A, 'GET', '/admin/security', null, owner)).json;
    assert.equal((await call(A, 'POST', '/admin/security', { revision: s.revision, currentPassword: 'demo123', settings: { ...s.settings, sessionMinutes: 10080, idleMinutes: 1440, browserSession: false } }, owner)).status, 200);
    const abandoned = await login(B), created = (await me(A, owner)).json.session.createdAt;
    clock += 9 * 3600000;
    assert.equal((await me(B, owner)).status, 200, 'no token-level eight-hour cutoff');
    for (let i = 0; i < 9; i++) {
      const active = await call(i % 2 ? A : B, 'POST', '/auth/activity', {}, owner); assert.equal(active.status, 200);
      assert.equal(active.json.session.createdAt, created); assert.equal(active.json.session.expiresAt, clock + 10080 * 60000);
      clock += 1439 * 60000;
    }
    assert.equal((await me(A, owner)).status, 200);assert.equal((await me(A, abandoned.json.token)).status, 401);
    assert.equal((await call(B, 'POST', '/auth/activity', {}, owner)).status, 200);
    const current = (await call(A, 'GET', '/admin/security', null, owner)).json;
    assert.equal((await call(A, 'POST', '/admin/security', { revision: current.revision, currentPassword: 'demo123', settings: { ...current.settings, sessionMinutes: 480, idleMinutes: 15 } }, owner)).status, 200);
  });
  await check('mail challenges, cooldowns and attempt limits are shared and cannot replay', async () => {
    for (const id of ['demo', 'admin', 'auditor']) assert.equal((await call(A, 'PATCH', `/admin/users/usr-${id}`, { email: `${id}@example.test` }, owner)).status, 200);
    const s = (await call(A, 'GET', '/admin/security', null, owner)).json;
    const saved = await call(B, 'POST', '/admin/security', { revision: s.revision, currentPassword: 'demo123', settings: { ...s.settings, otpEnabled: true, smtpHost: 'smtp.example.test', smtpUser: 'fixture', smtpFrom: 'sender@example.test', smtpPassword: 'synthetic-only' } }, owner);
    assert.equal(saved.status, 200);
    const challenge = await login(A); assert(challenge.json.otpRequired); const code = mail.at(-1).code;
    assert.equal((await login(B)).json.error, 'resend-too-soon');
    const verified = await call(B, 'POST', '/auth/otp/verify', { challengeId: challenge.json.challengeId, code });
    assert.equal(verified.status, 200); assert.equal((await me(A, verified.json.token)).status, 200);
    assert.equal((await call(A, 'POST', '/auth/otp/verify', { challengeId: challenge.json.challengeId, code })).json.error, 'invalid-code');
    clock += 61000;
    const bad = await login(B), realCode = mail.at(-1).code, wrong = realCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) assert.equal((await call(i % 2 ? A : B, 'POST', '/auth/otp/verify', { challengeId: bad.json.challengeId, code: wrong })).json.error, 'invalid-code');
    assert.equal((await call(A, 'POST', '/auth/otp/verify', { challengeId: bad.json.challengeId, code: realCode })).json.error, 'invalid-code');
    const current = (await call(A, 'GET', '/admin/security', null, owner)).json;
    assert.equal((await call(A, 'POST', '/admin/security', { revision: current.revision, currentPassword: 'demo123', settings: { ...current.settings, otpEnabled: false } }, owner)).status, 200);
  });
  await check('authenticator enrollment and login verification cross processes', async () => {
    let ownerSecret;
    for (const [username, password] of [['demo', 'demo123'], ['admin', 'admin']]) {
      const user = await login(A, username, password);
      const start = await call(A, 'POST', '/admin/totp/enroll', { currentPassword: password }, user.json.token);
      assert.equal(start.status, 200);
      assert.equal((await call(B, 'POST', '/admin/totp/enroll/confirm', { challengeId: start.json.challengeId, code: totp(start.json.secret, clock) }, user.json.token)).status, 200);
      if (username === 'demo') ownerSecret = start.json.secret;
    }
    clock += 30000;
    const s = (await call(B, 'GET', '/admin/security', null, owner)).json;
    assert.equal((await call(B, 'POST', '/admin/security', { revision: s.revision, currentPassword: 'demo123', totpCode: totp(ownerSecret, clock), settings: { ...s.settings, adminTotpRequired: true } }, owner)).status, 200);
    clock += 30000;
    const challenge = await login(A);
    assert(challenge.json.totpRequired);
    const verified = await call(B, 'POST', '/auth/totp/verify', { challengeId: challenge.json.challengeId, code: totp(ownerSecret, clock) });
    assert.equal(verified.status, 200); owner = verified.json.token;
    assert.equal((await me(A, owner)).status, 200);
    const created = await call(A, 'POST', '/admin/users', { username: 'shared-new-admin', nameEn: 'Shared Admin', roleId: 'role-system-admin', scope: { all: true } }, owner);
    const activated = await call(B, 'POST', '/auth/activate', { code: created.json.activation.code, password: 'Shared-new-password-123' });
    assert(activated.json.totpEnrollmentRequired && !activated.json.token);
    const enrolled = await call(A, 'POST', '/auth/totp/enroll/confirm', { challengeId: activated.json.challengeId, code: totp(activated.json.secret, clock) });
    assert.equal(enrolled.status, 200); assert.equal((await me(B, enrolled.json.token)).status, 200);
    assert.equal((await call(A, 'PATCH', `/admin/users/${created.json.user.id}`, { status: 'inactive' }, owner)).status, 200);
    assert.equal((await me(B, enrolled.json.token)).status, 401);
  });
  await check('shared-store outages and lost leases fail without returning uncommitted success or resetting identities', async () => {
    const saved = values.get('{security-regression}:identity');
    unavailable = true; assert.equal((await me(A, owner)).status, 503); unavailable = false;
    assert.equal(values.get('{security-regression}:identity'), saved);
    assert.equal((await me(B, owner)).status, 200);
    loseLease = true;
    assert.equal((await call(A, 'POST', '/admin/roles', { nameAr: 'لن يحفظ', nameEn: 'Uncommitted role', modules: ['metrics'], readOnly: true }, owner)).status, 503);
    assert(!(await call(B, 'GET', '/admin/roles', null, owner)).json.roles.some(r => r.nameEn === 'Uncommitted role'));
  });
  console.log(`${checks} shared-security groups passed across two independent API processes; Redis REST and email delivery simulated`);
} finally {
  for (const { timer } of pending.values()) clearTimeout(timer);
  for (const child of children) child.kill();
  server.close();
}
