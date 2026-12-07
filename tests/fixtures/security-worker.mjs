import { handleApi } from '../../server/api.js';
import { setClockForTests } from '../../server/identity/service.js';
import { configureSecurityForTests } from '../../server/security/service.js';
import { migrate } from '../../server/identity/store.js';
import { runSharedIdentity } from '../../server/identity/shared-store.js';
configureSecurityForTests({ deliver: async message => process.send({ mail: { code: message.code, to: message.to } }) });
process.on('message', async ({ id, method, path, body, token, now }) => {
  if (method === 'INITIALISE_FIXTURE') {
    await runSharedIdentity(db => { if (db) throw Error('fixture-exists'); const seed = { schemaVersion: 0 }; migrate(seed); return seed; }, async () => {});
    process.send({ id, result: { status: 200 } }); return;
  }
  setClockForTests(() => now);
  let status, text = '', bytes = 0, headers;
  const res = {
    writeHead(code, values) { status = code; headers = values; },
    setHeader() {}, getHeader() { return null; },
    write(chunk) { bytes += Buffer.byteLength(chunk); return true; },
    end(value = '') { text = String(value); bytes += Buffer.byteLength(text); }
  };
  try {
    await handleApi({ method, url: `/api${path}`, body: body || {}, headers: { host: 'localhost', 'x-demo-size': 'compact', ...(token ? { authorization: `Bearer ${token}` } : {}) }, socket: { remoteAddress: 'regression' } }, res);
    let json; try { json = JSON.parse(text); } catch { json = null; }
    process.send({ id, result: { status, json, bytes, headers } });
  } catch (error) { process.send({ id, error: error.message }); }
});
