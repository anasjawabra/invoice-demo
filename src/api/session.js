// The signed-in SESSION of the browser tab: the server-issued token + the `me` document (the account, its ONE role, its modules and its ONE geographic scope) in sessionStorage.
// Identity, role and authorised entities come ONLY from the account (`me`); there is no persona / organisation choice to store.
// Passwords are never stored. The signed token refers to a server-owned rolling
// session; storage follows the administrator's tab-only / persistent preference.
// Plain module (no React) so the api client, the auth context and tests/access-client.test.mjs share one implementation; storage and fetch are injectable for tests.
const KEY = 'ib_auth';
const LEGACY_KEYS = ['ib_user']; // sessions of the retired client-only login carry no token: they are discarded

let storage = null;      // test hook; default = window.sessionStorage when it exists, else memory
let fetchImpl = null;    // test hook; default = global fetch
const memory = new Map();
const mem = { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => { memory.set(k, String(v)); }, removeItem: (k) => { memory.delete(k); } };
const store = () => { if (storage) return storage; try { if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage; } catch { /* blocked */ } return mem; };
const doFetch = (...a) => (fetchImpl || fetch)(...a);

const EMPTY = Object.freeze({ token: null, me: null, session: null, notice: null, checking: false });
let state = EMPTY;
const listeners = new Set();
const emit = (event) => { for (const l of [...listeners]) { try { l(state, event); } catch { /* a listener must never break the session */ } } };
const set = (next, event) => { state = next; emit(event); };

function persist() {
  try {
    if (!state.token) { store().removeItem(KEY); if (!storage && typeof window !== 'undefined') window.localStorage.removeItem(KEY); return; }
    const raw = JSON.stringify({ token: state.token, me: state.me, session: state.session });
    store().setItem(KEY, raw); // never a password
    if (!storage && typeof window !== 'undefined') {
      if (state.session?.browserSession === false) window.localStorage.setItem(KEY, raw);
      else window.localStorage.removeItem(KEY);
    }
  } catch { /* storage unavailable: the session lives for this page only */ }
}
export function loadStoredSession() {
  try {
    for (const k of LEGACY_KEYS) store().removeItem(k);
    const raw = store().getItem(KEY) || (!storage && typeof window !== 'undefined' ? window.localStorage.getItem(KEY) : null); if (!raw) return EMPTY;
    const j = JSON.parse(raw);
    if (!j || typeof j.token !== 'string' || !j.token || !j.me) return EMPTY;
    return { token: j.token, me: j.me, session: j.session || null, notice: null, checking: true }; // always revalidated before use
  } catch { return EMPTY; }
}

export const getState = () => state;
export const getToken = () => state.token;
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** test hook: replace storage / fetch and reload the stored session */
export function __configure({ storage: s, fetch: f } = {}) { storage = s || null; fetchImpl = f || null; memory.clear(); listeners.clear(); state = loadStoredSession(); lastVersion = null; refreshing = null; renewing = null; logoutFlight = null; }

const API = '/api';
async function call(method, path, body, token) {
  let res;
  try {
    res = await doFetch(`${API}${path}`, { method, cache: 'no-store', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch { return { ok: false, status: 0, error: 'network' }; }
  const json = await res.json().catch(() => ({}));
  const version = res.headers && typeof res.headers.get === 'function' ? res.headers.get('x-access-version') : null;
  return { ok: res.ok, status: res.status, json, error: res.ok ? null : (json && json.error) || `http_${res.status}`, version };
}

/* ---------------------------------------------------------------- sign in / out ---------------------------------------------------------------- */
function adopt(json) {
  const me = json.me;
  set({ token: json.token, me, session: receiveSession(json.session), notice: null, checking: false }, 'login');
  lastVersion = me?.accessVersion ?? null;
  persist();
}
/** POST /api/auth/login — resolves { ok:true, me } or { ok:false, error:<server code> } */
export async function login(username, password, extra = {}) {
  if (logoutFlight) await logoutFlight.promise;
  const r = await call('POST', '/auth/login', { username: String(username || '').trim(), password: String(password || ''), captchaToken: extra?.captchaToken });
  if (r.ok && (r.json?.otpRequired || r.json?.totpRequired || r.json?.totpEnrollmentRequired)) return { ok: true, ...r.json };
  if (!r.ok || !r.json || !r.json.token || !r.json.me) return { ok: false, error: r.error || 'invalid_credentials', status: r.status };
  adopt(r.json); return { ok: true, me: r.json.me };
}
/** POST /api/auth/activate — the one-time code of an invited / re-invited account + a new password; signs the person in */
export async function activate(code, password, extra = {}) {
  if (logoutFlight) await logoutFlight.promise;
  const r = await call('POST', '/auth/activate', { code: String(code || '').trim(), password: String(password || ''), captchaToken: extra?.captchaToken });
  if (r.ok && (r.json?.otpRequired || r.json?.totpRequired || r.json?.totpEnrollmentRequired)) return { ok: true, ...r.json };
  if (!r.ok || !r.json || !r.json.token || !r.json.me) return { ok: false, error: r.error || 'invalid_activation_code', status: r.status, fields: r.json && r.json.fields };
  adopt(r.json); return { ok: true, me: r.json.me };
}
function clearSession(reason) {
  set({ ...EMPTY, notice: reason ? { code: reason } : null }, 'logout');
  persist();
  lastVersion = null;
}
let logoutFlight = null;
/** Server refusals clear the tab. Explicit sign-out waits for durable revocation. */
export function signOut(reason = null) {
  if (reason || !state.token) { clearSession(reason); return Promise.resolve(true); }
  if (logoutFlight?.token === state.token) return logoutFlight.promise;
  const token = state.token, flight = { token };
  logoutFlight = flight;
  flight.promise = (async () => {
    const r = await call('POST', '/auth/logout', {}, token);
    if (state.token !== token) return true;
    if (!r.ok && r.status !== 401) { set({ ...state, notice: { code: 'logout_failed' } }, 'notice'); return false; }
    clearSession(null); return true;
  })().finally(() => { if (logoutFlight === flight) logoutFlight = null; });
  return flight.promise;
}
export function clearNotice() { if (state.notice) set({ ...state, notice: null }, 'notice'); }

const receiveSession = (s) => s ? { ...s, receivedAt: Date.now() } : null;
// Access revalidation and activity requests can finish out of order. Compare the
// server snapshots, not arrival time; a newer policy may intentionally shorten a session.
function mergeSession(incoming) {
  const current = state.session;
  if (!incoming) return current;
  if (current && ((incoming.revision || 0) < (current.revision || 0) ||
      ((incoming.revision || 0) === (current.revision || 0) && (incoming.lastSeen < current.lastSeen || incoming.serverNow < current.serverNow ||
        (incoming.serverNow === current.serverNow && incoming.idleUntil <= current.idleUntil))))) return current;
  return receiveSession(incoming);
}
const mergeMe = incoming => state.me && incoming?.accessVersion < state.me.accessVersion ? state.me : incoming;
export function sessionDeadline(s) { return s ? s.receivedAt + Math.min(s.expiresAt, s.idleUntil) - s.serverNow : Infinity; }
/** Public authentication steps never attach an existing credential or cache results. */
export async function authRequest(path, body, { deferSession = false } = {}) {
  const r = await call(body === undefined ? 'GET' : 'POST', `/auth/${path}`, body);
  if (!r.ok) throw new Error(r.error || 'network');
  if (!deferSession && r.json?.token && r.json.me) adopt(r.json);
  return r.json;
}
export function finishEnrollment(result) { if (result?.token && result.me) adopt(result); }
let renewing = null;
export function renewActivity() {
  if (!state.token || logoutFlight?.token === state.token) return Promise.resolve(null);
  if (renewing?.token === state.token) return renewing.promise;
  const token = state.token;
  const flight = { token }; renewing = flight;
  flight.promise = (async () => {
    const r = await call('POST', '/auth/activity', {}, token);
    if (state.token !== token || logoutFlight?.token === token) return null;
    if (r.status === 401) { signOut('unauthenticated'); return null; }
    if (!r.ok) return null;
    set({ ...state, me: mergeMe(r.json.me), session: mergeSession(r.json.session) }, 'activity'); persist(); return state.session;
  })().finally(() => { if (renewing === flight) renewing = null; });
  return flight.promise;
}

/* ---------------------------------------------------------------- re-validation and live changes ---------------------------------------------------------------- */
let refreshing = null;
let lastVersion = null;
/** GET /api/auth/me — re-reads the person's access. 401 → signed out with a message; other failures keep the session (the next request decides). */
export function refreshMe() {
  if (!state.token || logoutFlight?.token === state.token) return Promise.resolve(null);
  if (refreshing?.token === state.token) return refreshing.promise;
  const tokenAtStart = state.token;
  const flight = { token: tokenAtStart }; refreshing = flight;
  flight.promise = (async () => {
    const r = await call('GET', '/auth/me', null, tokenAtStart);
    if (state.token !== tokenAtStart || logoutFlight?.token === tokenAtStart) return state.me; // signed out or in again meanwhile
    if (r.status === 401 || r.status === 403 && (r.error === 'account_inactive')) { signOut(r.error === 'account_inactive' ? 'account_inactive' : 'unauthenticated'); return null; }
    if (!r.ok || !r.json) { if (state.checking) set({ ...state, checking: false }, 'checked'); return state.me; }
    const me = mergeMe(r.json.me || r.json);
    lastVersion = me.accessVersion ?? lastVersion;
    set({ ...state, me, session: mergeSession(r.json.session), checking: false }, 'me');
    persist();
    return me;
  })().finally(() => { if (refreshing === flight) refreshing = null; });
  return flight.promise;
}
/** the api client reports the `x-access-version` header of every response: a change re-reads `me` so permission / scope changes apply without signing in again */
export function noteAccessVersion(v) {
  if (v === null || v === undefined || v === '') return;
  const n = Number(v); const cur = Number.isFinite(n) ? n : v;
  if (lastVersion === null) { lastVersion = cur; return; }
  if (cur !== lastVersion) { lastVersion = cur; refreshMe(); }
}
/** the api client reports a 401 of a request that carried this token */
export function noteUnauthenticated(tokenUsed) { if (tokenUsed && tokenUsed === state.token) signOut('unauthenticated'); }

// first load of the module: pick up a stored session (re-validated by the provider via refreshMe)
state = loadStoredSession();
