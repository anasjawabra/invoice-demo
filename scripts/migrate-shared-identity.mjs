// One-time staging migration. Explicitly point IIM_IDENTITY_FILE at the existing
// store; preserve IIM_AUTH_SECRET if that deployment already uses it. The source
// is never overwritten and an existing Redis document is never replaced.
import fs from 'node:fs/promises';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { runSharedIdentity, sharedEncryptionKey } from '../server/identity/shared-store.js';
import { loadSecretKey } from '../server/security/secret-key.js';
const source = process.env.IIM_IDENTITY_FILE;
if (!source || source === ':memory:') throw Error('Set IIM_IDENTITY_FILE to the existing identity JSON file.');
const db = JSON.parse(await fs.readFile(source, 'utf8'));
if (db.schemaVersion !== 3 || !Array.isArray(db.users) || !Array.isArray(db.roles) || !db.users.length) throw Error('Expected an existing schema-3 identity store; no data was changed.');
const secrets = [
  ...['smtpPasswordEncrypted', 'captchaSecretEncrypted'].filter(k => db.security?.[k]).map(k => [db.security, k]),
  ...db.users.filter(u => u.mfa?.secret).map(u => [u.mfa, 'secret'])
];
const newKey = sharedEncryptionKey();
if (secrets.length) {
  const keyFile = source + '.key';
  await fs.access(process.platform === 'win32' ? keyFile + '.dpapi' : keyFile);
  const oldKey = await loadSecretKey(keyFile);
  for (const [object, property] of secrets) {
    const b = Buffer.from(object[property], 'base64'), decipher = createDecipheriv('aes-256-gcm', oldKey, b.subarray(0, 12));
    decipher.setAuthTag(b.subarray(12, 28));
    const value = Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]);
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', newKey, iv);
    const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
    object[property] = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64'); value.fill(0);
  }
  oldKey.fill(0);
}
await runSharedIdentity(existing => { if (existing) throw Error('Shared identity already exists; migration refused.'); return db; }, async () => {});
console.log('Shared identity initialised. Existing users, roles, scopes, sessions and audit were preserved; source file unchanged.');
