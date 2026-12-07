// Finance security services adapted to IIM's identity store and permission model.
import { randomBytes } from 'node:crypto';
import { getDb, dbFile, persist, commit, storageInfo } from '../identity/store';
import { ApiError, authenticate, verifyLoginCredentials, activate, signedInState, meOf, identityNow, checkPassword, auditLog, auditDenied, accessOfUser } from '../identity/service';
import { verifyPassword, hashPassword } from '../identity/crypto';
import { createLoginSecurity, publicSecurity, safeSecurity, securityOf } from './login-security.js';
import { createTotpSecurity } from './totp-security.js';
import { sessionView, revokeOtherSessions, revokeSession } from './sessions.js';
import { identityContext, sharedEncryptionKey } from '../identity/shared-store.js';

let runtimes = new WeakMap(), testOptions = {};
export function configureSecurityForTests(options = {}) { testOptions = options; runtimes = new WeakMap(); }
function runtime() {
  const db = getDb(); let rt = runtimes.get(db);
  if (!rt) {
    const shared = identityContext.getStore()?.mode === 'redis';
    const runtimeState = shared ? (db.securityRuntime ||= {}) : undefined;
    const security = createLoginSecurity(dbFile(), { now: identityNow, ...(shared ? { encryptionKey: sharedEncryptionKey(), runtimeState } : {}), ...testOptions });
    rt = { security, totp: createTotpSecurity({ seal: security.seal, unseal: security.unseal, now: identityNow, runtimeState }), queue: Promise.resolve() };
    runtimes.set(db, rt);
  }
  return rt;
}
const isSecurityAdmin = u => !accessOfUser(u).readOnly && accessOfUser(u).permissions.has('system_settings');
const securityState = () => ({ settings: safeSecurity(getDb()), revision: getDb().securityRevision || 0, storage: storageInfo() });
const sessionState = a => ({ me: meOf(a), session: sessionView(a.session, identityNow()), security: publicSecurity(getDb()) });
function needSettings(a, write = false) {
  if (!a.access.permissions.has('system_settings')) { auditDenied(a.user, 'system_settings', '/admin/security'); throw new ApiError(403, 'forbidden', { permission: 'system_settings' }); }
  if (write && a.access.readOnly) throw new ApiError(403, 'read_only_role');
}
function currentUser(a, password) {
  const u = getDb().users.find(x => x.id === a.user.id && x.status === 'active');
  if (!u || !verifyPassword(password, u.credential)) throw new ApiError(400, 'current-password-invalid');
  return u;
}
function event(user, action, ar, en) { auditLog(user, action, 'security', 'system', { ar, en }); }
async function completeLogin(u) {
  const { security, totp } = runtime(), db = getDb(), policy = securityOf(db);
  if (isSecurityAdmin(u) && policy.adminTotpRequired) {
    if (!u.mfa?.secret) return { totpEnrollmentRequired: true, ...totp.challenge(u, 'enroll-login', db.securityRevision || 0) };
    return { totpRequired: true, ...totp.challenge(u, 'login', db.securityRevision || 0) };
  }
  if (policy.otpEnabled) return { otpRequired: true, ...await security.begin(u, 'login', db) };
  return signedInState(u);
}
const KNOWN = new Set(['invalid-security-settings','invalid-session-duration','user-email-required','mail-not-configured','captcha-not-configured','captcha-test-key','mail-connection-failed','captcha-required','captcha-failed','try-later','resend-too-soon','mail-delivery-failed','invalid-code','totp-not-enrolled','reset-disabled','admin-enrollment-required','stale-revision','disable-totp-policy-first','totp-already-enrolled']);
export function asSecurityError(e) {
  if (e instanceof ApiError) return e;
  return KNOWN.has(e.message) ? new ApiError(e.message === 'try-later' ? 429 : 400, e.message) : new ApiError(500, 'server_error');
}
// Serialize security writes, and recheck the session and revision after async mail/CAPTCHA checks.
function serialize(fn) { const rt = runtime(); const run = rt.queue.then(fn); rt.queue = run.catch(() => {}); return run; }

export async function securityRoute(req, path, body = {}) {
  const method = req.method || 'GET', db = getDb(), { security, totp } = runtime();
  const b = body && !Array.isArray(body) ? body : {};
  if (path === '/auth/status' && method === 'GET') return { security: publicSecurity(db) };
  if (['/auth/login','/auth/activate','/auth/otp/verify','/auth/totp/verify','/auth/totp/enroll/confirm','/auth/otp/resend','/auth/reset/request','/auth/reset/confirm'].includes(path) && method === 'POST') {
    security.rate(`public:${req.socket?.remoteAddress || 'local'}`, 100);
    if (path === '/auth/login') {
      await security.captcha(req, securityOf(db), b.captchaToken);
      const u = verifyLoginCredentials(b);
      return completeLogin(u);
    }
    if (path === '/auth/activate') {
      await security.captcha(req, securityOf(db), b.captchaToken);
      return completeLogin(activate(b, { signIn: false }));
    }
    if (path === '/auth/totp/enroll/confirm') return serialize(async () => {
      security.rate(`totp:${String(b.challengeId).slice(0,64)}`, 8);
      const u = db.users.find(x => x.id === totp.userId(b.challengeId) && x.status === 'active');
      if (!u || !isSecurityAdmin(u) || !securityOf(db).adminTotpRequired || u.mfa?.secret) throw Error('invalid-code');
      const recoveryCodes = await totp.consume(b.challengeId, b.code, u, 'enroll-login', db.securityRevision || 0);
      persist(); event(u, 'totp_enrolled', 'ربط تطبيق المصادقة عند أول دخول', 'Authenticator linked at first sign-in');
      return { ...signedInState(u, { mfa: true }), recoveryCodes };
    });
    if (path === '/auth/totp/verify') return serialize(async () => {
      security.rate(`totp:${String(b.challengeId).slice(0,64)}`, 8);
      const u = db.users.find(x => x.id === totp.userId(b.challengeId) && x.status === 'active');
      if (!u || !isSecurityAdmin(u) || !securityOf(db).adminTotpRequired) throw Error('invalid-code');
      await totp.consume(b.challengeId, b.code, u, 'login', db.securityRevision || 0); persist();
      return signedInState(u, { mfa: true }); // Finance uses the authenticator instead of email OTP for administrators.
    });
    if (path === '/auth/otp/verify') {
      const u = security.consume(b.challengeId, b.code, 'login', db);
      if (!securityOf(db).otpEnabled || isSecurityAdmin(u) && securityOf(db).adminTotpRequired) throw Error('invalid-code');
      return signedInState(u);
    }
    if (path === '/auth/otp/resend') return { otpRequired: true, ...await security.resend(b.challengeId, db) };
    if (path === '/auth/reset/request') {
      if (!securityOf(db).resetEnabled) throw Error('reset-disabled');
      security.rate(`reset:${req.socket?.remoteAddress || 'local'}`, 10);
      await security.captcha(req, securityOf(db), b.captchaToken);
      const email = String(b.email || '').trim().toLowerCase();
      const users = db.users.filter(u => u.status === 'active' && u.email?.toLowerCase() === email);
      let challenge = { challengeId: randomBytes(32).toString('hex'), expiresAt: identityNow() + securityOf(db).otpMinutes * 60000, resendAfter: securityOf(db).resendSeconds };
      if (users.length === 1) { try { challenge = await security.begin(users[0], 'reset', db); } catch { /* same response for unknown accounts and failed delivery */ } }
      return challenge;
    }
    if (path === '/auth/reset/confirm') {
      if (!securityOf(db).resetEnabled) throw Error('reset-disabled');
      checkPassword(b.password, '');
      const u = security.consume(b.challengeId, b.code, 'reset', db);
      checkPassword(b.password, u.username);
      u.credential = hashPassword(b.password); u.tokenVersion += 1;
      security.invalidate(u.id); commit();
      event(u, 'password_reset', 'إعادة تعيين كلمة المرور بالبريد', 'Password reset by email');
      return { ok: true };
    }
  }
  if (!['/auth/me','/auth/activity','/auth/logout','/admin/security','/admin/security/test-mail','/admin/totp/enroll','/admin/totp/enroll/confirm','/admin/totp/unenroll'].includes(path)) return null;
  const a = authenticate(req);
  if (path === '/auth/logout' && method === 'POST') { if (a) revokeSession(a.sid); return { ok: true }; }
  if (!a) throw new ApiError(401, 'unauthenticated');
  if (path === '/auth/me' && method === 'GET') return sessionState(a);
  if (path === '/auth/activity' && method === 'POST') { a.session.lastSeen = Math.max(a.session.lastSeen, identityNow()); persist(); return sessionState(a); }
  needSettings(a, method !== 'GET');
  if (path === '/admin/security' && method === 'GET') return securityState();
  if (method !== 'POST') throw new ApiError(405, 'method_not_allowed');
  security.rate(`settings:${a.user.id}`, 15);
  if (path === '/admin/security/test-mail') { await security.verifyMail(securityOf(db)); return { ok: true }; }
  return serialize(async () => {
    const fresh = authenticate(req); if (!fresh) throw new ApiError(401, 'unauthenticated'); needSettings(fresh, true);
    if (path === '/admin/totp/enroll/confirm') {
      const u = db.users.find(x => x.id === a.user.id);
      const recoveryCodes = await totp.consume(b.challengeId, b.code, u, 'enroll', a.sid);
      persist(); event(u, 'totp_enrolled', 'ربط تطبيق المصادقة', 'Authenticator linked'); return { recoveryCodes };
    }
    const u = currentUser(a, b.currentPassword);
    if (path === '/admin/totp/enroll') {
      if (u.mfa?.secret) throw Error('totp-already-enrolled');
      return totp.challenge(u, 'enroll', a.sid);
    }
    if (path === '/admin/totp/unenroll') {
      if (securityOf(db).adminTotpRequired) throw Error('disable-totp-policy-first');
      await totp.stepUp(u, b.code); delete u.mfa; persist();
      event(u, 'totp_unenrolled', 'فك ربط تطبيق المصادقة', 'Authenticator unlinked'); return { ok: true };
    }
    if (path === '/admin/security') {
      if (b.revision !== (db.securityRevision || 0)) throw Error('stale-revision');
      const candidate = await security.settings(db, b.settings || {});
      if (candidate.adminTotpRequired && db.users.some(x => x.status === 'active' && isSecurityAdmin(x) && !x.mfa?.secret)) throw Error('admin-enrollment-required');
      const verified = structuredClone(u);
      if (candidate.adminTotpRequired || securityOf(db).adminTotpRequired) await totp.stepUp(verified, b.totpCode);
      if (candidate.otpEnabled || candidate.resetEnabled) await security.verifyMail(candidate);
      if (candidate.captchaEnabled) await security.captcha(req, candidate, b.captchaToken);
      const final = authenticate(req); if (!final) throw new ApiError(401, 'unauthenticated'); needSettings(final, true);
      currentUser(final, b.currentPassword);
      if (b.revision !== (db.securityRevision || 0)) throw Error('stale-revision');
      if (candidate.adminTotpRequired && db.users.some(x => x.status === 'active' && isSecurityAdmin(x) && !x.mfa?.secret)) throw Error('admin-enrollment-required');
      if (verified.mfa) u.mfa = verified.mfa;
      if (candidate.adminTotpRequired) a.session.mfa = true;
      db.security = candidate; db.securityRevision = (db.securityRevision || 0) + 1;
      revokeOtherSessions(a.sid); commit();
      event(u, 'security_settings_saved', 'حفظ إعدادات الدخول والأمان', 'Sign-in and security settings saved');
      return securityState();
    }
    throw new ApiError(404, 'not_found');
  });
}
