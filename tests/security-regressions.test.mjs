import assert from 'node:assert/strict';
import { resetForTests, getDb, setClockForTests } from '../server/identity/index.js';
import { handleIdentityRoute } from '../server/adminApi.js';
import { configureSecurityForTests } from '../server/security/service.js';
import { totp } from '../server/security/totp-security.js';
import * as client from '../src/api/session.js';

process.env.IIM_ADMINISTRATION_MODE = 'live';
let time, messages, checks = 0;
function fresh() { resetForTests(':memory:'); time = Date.now(); setClockForTests(() => time); messages = []; configureSecurityForTests({ deliver: async m => messages.push(m), encryptionKey: Buffer.alloc(32, 8) }); }
async function call(method, path, body, token) {
  let result;
  await handleIdentityRoute({ method, headers: { host: 'localhost', ...(token ? { authorization: `Bearer ${token}` } : {}) }, socket: { remoteAddress: 'regression' } }, { writeHead(status) { this.status = status; }, end(text) { result = { status: this.status, ...JSON.parse(text) }; } }, path, body);
  return result;
}
const login = (username = 'demo', password = 'demo123') => call('POST', '/auth/login', { username, password });
const save = async (token, patch, extra = {}) => { const s = await call('GET', '/admin/security', null, token); return call('POST', '/admin/security', { revision: s.revision, settings: { ...s.settings, ...patch }, currentPassword: 'demo123', ...extra }, token); };
const check = async (name, fn) => { await fn(); checks++; console.log('PASS', name); };

await check('removed email cannot reset a password, even when the email is changed back', async () => {
  fresh(); const admin = await login();
  assert.equal((await call('PATCH', '/admin/users/usr-demo', { email: 'old@example.test' }, admin.token)).status, 200);
  assert.equal((await save(admin.token, { resetEnabled: true, smtpHost: 'smtp.example.test', smtpUser: 'test', smtpFrom: 'sender@example.test', smtpPassword: 'Synthetic-only' })).status, 200);
  const challenge = await call('POST', '/auth/reset/request', { email: 'old@example.test' }), sent = messages.at(-1);
  assert.equal((await call('PATCH', '/admin/users/usr-demo', { email: 'new@example.test' }, admin.token)).status, 200);
  assert.equal((await call('PATCH', '/admin/users/usr-demo', { email: 'old@example.test' }, admin.token)).status, 200);
  assert.equal((await call('POST', '/auth/reset/confirm', { challengeId: challenge.challengeId, code: sent.code, password: 'Changed-with-old-mail-123' })).error, 'invalid-code');
  assert.equal((await login()).status, 200, 'the original credential is preserved');
  time += 61000;
  const current = await call('POST', '/auth/reset/request', { email: 'old@example.test' });
  assert.equal((await call('POST', '/auth/reset/confirm', { challengeId: current.challengeId, code: messages.at(-1).code, password: 'Current-valid-reset-123' })).status, 200);
  assert.equal((await login('demo', 'Current-valid-reset-123')).status, 200);
});

await check('new administrators enroll before obtaining any session; recovery codes and challenges are single-use', async () => {
  fresh(); const owner = await login(); let ownerSecret;
  for (const [username, password] of [['demo', 'demo123'], ['admin', 'admin']]) {
    const a = await login(username, password), e = await call('POST', '/admin/totp/enroll', { currentPassword: password }, a.token);
    assert.equal((await call('POST', '/admin/totp/enroll/confirm', { challengeId: e.challengeId, code: totp(e.secret, time) }, a.token)).status, 200);
    if (username === 'demo') ownerSecret = e.secret;
  }
  time += 30000;
  assert.equal((await save(owner.token, { adminTotpRequired: true }, { totpCode: totp(ownerSecret, time) })).status, 200);
  const invited = await call('POST', '/admin/users', { username: 'regressionadmin', nameEn: 'Regression Admin', email: 'newadmin@example.test', roleId: 'role-system-admin', scope: { all: true } }, owner.token);
  assert.equal(invited.status, 201);
  const activated = await call('POST', '/auth/activate', { code: invited.activation.code, password: 'Synthetic-password-123' });
  assert.equal(activated.totpEnrollmentRequired, true); assert(!activated.token);
  assert.equal((await call('GET', '/auth/me', null, activated.challengeId)).status, 401, 'enrollment ticket is not a session');
  assert.equal((await call('POST', '/auth/totp/verify', { challengeId: activated.challengeId, code: totp(activated.secret, time) })).error, 'invalid-code', 'cannot use an enrollment ticket as a login challenge');
  // An invalid purpose consumes the old ticket; retrying password sign-in starts a new enrollment.
  const enrollment = await login('regressionadmin', 'Synthetic-password-123');
  const confirmed = await call('POST', '/auth/totp/enroll/confirm', { challengeId: enrollment.challengeId, code: totp(enrollment.secret, time) });
  assert.equal(confirmed.status, 200); assert.equal(confirmed.recoveryCodes.length, 8);
  assert.equal((await call('GET', '/auth/me', null, confirmed.token)).status, 200);
  assert.equal((await call('POST', '/auth/totp/enroll/confirm', { challengeId: enrollment.challengeId, code: totp(enrollment.secret, time) })).error, 'invalid-code');
  const next = await login('regressionadmin', 'Synthetic-password-123'); assert(next.totpRequired && !next.secret);
  assert.equal((await call('POST', '/auth/totp/verify', { challengeId: next.challengeId, code: confirmed.recoveryCodes[0] })).status, 200);
  const replay = await login('regressionadmin', 'Synthetic-password-123');
  assert.equal((await call('POST', '/auth/totp/verify', { challengeId: replay.challengeId, code: confirmed.recoveryCodes[0] })).error, 'invalid-code');
});

await check('demo administration is read-only on the server; staging keeps real administration', async () => {
  fresh(); process.env.IIM_ADMINISTRATION_MODE = 'demo';
  const demo = await login(); assert.equal(demo.me.administrationMode, 'demo');
  const before = JSON.stringify(getDb().roles);
  assert.equal((await call('POST', '/admin/roles', { nameAr: 'تجربة', nameEn: 'Demo', modules: ['metrics'], readOnly: true }, demo.token)).error, 'demo_read_only');
  assert.equal(JSON.stringify(getDb().roles), before);
  assert.equal((await call('GET', '/admin/roles', null, demo.token)).status, 200);
  process.env.IIM_ADMINISTRATION_MODE = 'live';
  assert.equal((await call('GET', '/auth/me', null, demo.token)).me.administrationMode, 'live');
  const saved = await call('POST', '/admin/roles', { nameAr: 'دور اختبار', nameEn: 'Regression role', modules: ['metrics'], readOnly: true }, demo.token);
  assert.equal(saved.status, 201);
  assert((await call('GET', '/admin/roles', null, demo.token)).roles.some(r => r.id === saved.role.id));
});

await check('late access refresh cannot regress activity or permissions, but a newer policy can shorten deadlines', async () => {
  const savedNow = Date.now; let now = 100000, release, policy = false;
  Date.now = () => now;
  try {
    const values = new Map(), storage = { getItem: k => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
    const response = json => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => json });
    const me = { id: 'test', accessVersion: 1 };
    client.__configure({ storage, fetch: async url => {
      if (url.endsWith('/login')) return response({ token: 'fixture', me, session: { expiresAt: 1000000, idleUntil: 160000, serverNow: 100000, revision: 0 } });
      if (url.endsWith('/activity')) return response({ me: { ...me, accessVersion: 2 }, session: { expiresAt: 1000000, idleUntil: 216000, serverNow: 156000, revision: 0 } });
      if (policy) return response({ me: { ...me, accessVersion: 3 }, session: { expiresAt: 170000, idleUntil: 170000, serverNow: 160000, revision: 1 } });
      return new Promise(resolve => { release = () => resolve(response({ me, session: { expiresAt: 1000000, idleUntil: 160000, serverNow: 155000, revision: 0 } })); });
    } });
    await client.login('fixture', 'fixture'); now = 155000; const delayed = client.refreshMe();
    now = 156000; await client.renewActivity(); now = 160000; release(); await delayed;
    assert.equal(client.sessionDeadline(client.getState().session), 216000);
    assert.equal(client.getState().me.accessVersion, 2);
    policy = true; await client.refreshMe(); assert.equal(client.sessionDeadline(client.getState().session), 170000);
  } finally { Date.now = savedNow; }
});
await check('logout awaits acknowledgement, ignores late refresh, and preserves a retryable session on network failure', async () => {
  const values = new Map(), storage = { getItem: k => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  const response = (json, status = 200) => ({ ok: status === 200, status, headers: { get: () => null }, json: async () => json });
  const me = { id: 'fixture', accessVersion: 1 }, session = { lastSeen: 1000, expiresAt: 999999, idleUntil: 999999, serverNow: 1000, revision: 0 };
  let releaseMe, releaseActivity, releaseLogout, failLogout = true, count = 0;
  client.__configure({ storage, fetch: async url => {
    if (url.endsWith('/login')) return response({ token: `fixture-${++count}`, me, session });
    if (url.endsWith('/me')) return new Promise(resolve => { releaseMe = () => resolve(response({ me, session })); });
    if (url.endsWith('/activity')) return new Promise(resolve => { releaseActivity = () => resolve(response({ me, session })); });
    return new Promise(resolve => { releaseLogout = () => resolve(response({}, failLogout ? 503 : 200)); });
  } });
  await client.login('test', 'test'); const token = client.getToken();
  const late = client.refreshMe(), activity = client.renewActivity(), logout = client.signOut();
  assert.equal(client.signOut(), logout, 'duplicate sign-out shares the request');
  assert.equal(client.getToken(), token); assert(values.has('ib_auth'));
  releaseMe(); releaseActivity(); await late; await activity; releaseLogout();
  assert.equal(await logout, false); assert.equal(client.getToken(), token); assert.equal(client.getState().notice.code, 'logout_failed');
  failLogout = false; const lateAgain = client.refreshMe(), activityAgain = client.renewActivity(), retry = client.signOut();
  releaseLogout(); assert.equal(await retry, true); assert.equal(client.getToken(), null); assert(!values.has('ib_auth'));
  releaseMe(); releaseActivity(); await lateAgain; await activityAgain; assert.equal(client.getToken(), null);
  await client.login('test', 'test'); const oldRefresh = client.refreshMe(), releaseOld = releaseMe;
  const successfulLogout = client.signOut(); releaseLogout(); await successfulLogout; await client.login('test', 'test');
  const newRefresh = client.refreshMe(); assert.notEqual(releaseMe, releaseOld, 'old request cannot block a new session');
  releaseOld(); await oldRefresh; releaseMe(); await newRefresh; assert.equal(client.getToken(), 'fixture-3');
});
setClockForTests(null);
console.log(`${checks} security regression groups passed`);
