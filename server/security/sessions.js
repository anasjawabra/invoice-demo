// Finance's current rolling deadlines, adapted to IIM's signed bearer tokens.
// Sessions live beside identity so service reloads keep deadlines and revocations.
import { getDb, persist, signingSecret } from '../identity/store';
import { signToken, randomId } from '../identity/crypto';
import { securityOf } from './login-security.js';

export function issueSession(user, now, { mfa = false } = {}) {
  const db = getDb();
  db.sessions ||= {};
  for (const [id, s] of Object.entries(db.sessions)) if (!validSession(s, now, db)) delete db.sessions[id];
  const sid = randomId('session');
  db.sessions[sid] = { userId: user.id, tokenVersion: user.tokenVersion, createdAt: now, lastSeen: now, mfa };
  // Expiry belongs to the durable server record, not an immutable token timestamp.
  const token = signToken(signingSecret(), { uid: user.id, tv: user.tokenVersion, sid });
  persist();
  return token;
}
export function validSession(s, now, db = getDb()) {
  if (!s) return false;
  const p = securityOf(db);
  return now < s.lastSeen + Math.min(p.sessionMinutes, p.idleMinutes) * 60000;
}
export function sessionOf(payload, now) {
  const s = getDb().sessions?.[payload.sid];
  return s && s.userId === payload.uid && s.tokenVersion === payload.tv && validSession(s, now) ? s : null;
}
export function sessionView(s, now) {
  const p = securityOf(getDb());
  return { createdAt: s.createdAt, lastSeen: s.lastSeen, expiresAt: s.lastSeen + p.sessionMinutes * 60000, idleUntil: s.lastSeen + p.idleMinutes * 60000, serverNow: now, revision: getDb().securityRevision || 0, browserSession: p.browserSession };
}
export function revokeSession(sid) { if (getDb().sessions?.[sid]) { delete getDb().sessions[sid]; persist(); } }
export function revokeOtherSessions(sid) {
  const db = getDb();
  for (const id of Object.keys(db.sessions || {})) if (id !== sid) delete db.sessions[id];
}
