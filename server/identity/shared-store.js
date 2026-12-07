import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

export const identityContext = new AsyncLocalStorage();
export const sharedIdentityEnabled = () => !!(process.env.IIM_REDIS_REST_URL || process.env.IIM_REDIS_REST_TOKEN || process.env.VERCEL);
export function sharedEncryptionKey() {
  const raw = process.env.IIM_SECURITY_KEY || '';
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw)) throw Error('shared-identity-not-configured');
  return Buffer.from(raw, 'base64');
}
const encode = (db, key) => {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
  const bytes = Buffer.concat([cipher.update(JSON.stringify(db), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64');
};
const decode = (raw, key) => {
  const bytes = Buffer.from(raw, 'base64'), cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString('utf8'));
};
// The compare-and-write is atomic. An expired lease cannot overwrite a newer
// request, acknowledge a lost update, replay a challenge, or resurrect a logout.
export const COMMIT = "if redis.call('get',KEYS[1]) == ARGV[1] then redis.call('set',KEYS[2],ARGV[2]); redis.call('del',KEYS[1]); return 1 else return 0 end";
export const UNLOCK = "if redis.call('get',KEYS[1]) == ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end";

export async function runSharedIdentity(initialise, fn) {
  const endpoint = process.env.IIM_REDIS_REST_URL, token = process.env.IIM_REDIS_REST_TOKEN;
  if (!endpoint || !token) throw Error('shared-identity-not-configured');
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) throw Error('shared-identity-not-configured');
  const key = sharedEncryptionKey();
  const namespace = process.env.IIM_IDENTITY_NAMESPACE || 'iim';
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(namespace)) throw Error('shared-identity-not-configured');
  // Matching hash tags keep both keys in the same Redis cluster slot.
  const documentKey = `{${namespace}}:identity`, lockKey = `{${namespace}}:identity-lock`;
  async function command(...args) {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw Error('shared-identity-unavailable');
    const result = await res.json();
    if (result.error) throw Error('shared-identity-unavailable');
    return result.result;
  }
  const owner = randomBytes(24).toString('hex'), deadline = Date.now() + 10000;
  while (await command('SET', lockKey, owner, 'NX', 'PX', 60000) !== 'OK') {
    if (Date.now() >= deadline) throw Error('shared-identity-busy');
    await new Promise(resolve => setTimeout(resolve, 30 + Math.floor(Math.random() * 30)));
  }
  let closed = false;
  try {
    const raw = await command('GET', documentKey);
    const db = initialise(raw === null ? null : decode(raw, key));
    const context = { db, mode: 'redis', file: null, dirty: false, closed: false };
    context.finish = async () => {
      if (closed) return;
      if (await command('EVAL', COMMIT, 2, lockKey, documentKey, owner, encode(db, key)) !== 1) throw Error('shared-identity-lease-lost');
      closed = true; context.closed = true;
    };
    return await identityContext.run(context, async () => { const result = await fn(); await context.finish(); return result; });
  } finally {
    if (!closed) await command('EVAL', UNLOCK, 1, lockKey, owner).catch(() => {});
  }
}

// JSON-backed map: challenges, attempt counters and cooldowns travel with the
// encrypted identity document instead of living in one function's memory.
export function documentMap(object, name) {
  object[name] ||= Object.create(null);
  const values = object[name];
  return {
    get: key => Object.hasOwn(values, key) ? values[key] : undefined,
    has: key => Object.hasOwn(values, key),
    set(key, value) { Object.defineProperty(values, key, { value, enumerable: true, configurable: true, writable: true }); return this; },
    delete: key => delete values[key], clear() { for (const key of Object.keys(values)) delete values[key]; },
    keys: () => Object.keys(values).values(),
    get size() { return Object.keys(values).length; },
    [Symbol.iterator]: () => Object.entries(values).values()
  };
}
