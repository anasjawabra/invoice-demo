// Build the same two runtime artifacts as Docker, then exercise them over HTTP.
// Keep existing dist/ files intact while checking the post-login API requests.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { build as buildFrontend } from 'vite';
import { build as buildServer } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
await mkdir(path.join(root, '.test-build'), { recursive: true });
const runtime = await mkdtemp(path.join(root, '.test-build', 'deployment-'));
await buildFrontend({ root, logLevel: 'warn', build: { outDir: path.join(runtime, 'dist') } });
await buildServer({
  absWorkingDir: root, entryPoints: ['server/standalone.js'], bundle: true,
  platform: 'node', format: 'esm', outfile: path.join(runtime, 'dist-server/server.mjs'), logLevel: 'error'
});

const testTahseel = process.argv.includes('--tahseel');
const feed = path.join(runtime,'tahseel-test.json');
if (testTahseel) await writeFile(feed,JSON.stringify({
  version:'deployment-test',
  TAHSEEL:[{bill_number:'000101',account_id:'000202',sadad_biller_id:'177',creation_date:'2020-02-02',
    bill_amount:'100',revenue_amount:'100',beneficiary_government_entity:'019004101000000000',
    payment_state:'RECON',collected_amount:'100',payment_date:'2020-02-04',reconciliation_date:'2020-02-05'},
    {bill_number:'bad',sadad_biller_id:'177',creation_date:'2020-02-01',bill_amount:'12.50'}],
  sources:{BALADY_BILLS:[{bill_number:'000202',license_number:'LIC'}],FURAS:[{sadadnumber:'000101',contractnumber:'CT'}]}
}));
const reservation = http.createServer();
reservation.listen(0, '127.0.0.1');
await once(reservation, 'listening');
const port = reservation.address().port;
await new Promise((resolve) => reservation.close(resolve));
const child = spawn(process.execPath, ['dist-server/server.mjs'], {
  cwd: runtime, env: {
    ...(testTahseel ? {IIM_INVOICE_SOURCE:'tahseel', IIM_TAHSEEL_FILE:feed} : {}),
    PORT: String(port), IIM_BIND_HOST: '127.0.0.1', DEMO_SIZE: 'compact',
    IIM_IDENTITY_FILE: ':memory:', IIM_PLANS_FILE: ':memory:', IIM_ADMINISTRATION_MODE: 'live'
  },
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
});
const exited = once(child, 'exit');
let output = '';
child.stdout.on('data', (part) => { output += part; });
child.stderr.on('data', (part) => { output += part; });
const base = `http://127.0.0.1:${port}`;
const request = (route, options = {}) => fetch(base + route, { ...options, signal: AbortSignal.timeout(5000) });

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (output.includes(`listening on port ${port}`)) { ready = true; break; }
    assert.equal(child.exitCode, null, output);
    await delay(100);
  }
  assert.ok(ready, `Server did not start:\n${output}`);

  const index = await readFile(path.join(runtime, 'dist/index.html'), 'utf8');
  const routes = [
    '/login', '/insights', '/dashboard', '/insights?view=dashboard', '/insights-2', '/workspaces',
    '/workspaces?analysis=quality', '/review?view=pending', '/reports?r=monthly', '/assistant',
    '/decisions', '/collection', '/invoices?pick=invoice', '/invoices/sample', '/exclusions',
    '/enforcement?view=eefaa', '/enforcement/violations/sample', '/enforcement-orders/sample',
    '/planning/new', '/contracts/sample', '/reference/metrics/sample', '/products/balady-licences',
    '/settings/security', '/settings/users', '/settings/roles'
  ];
  for (const route of routes) {
    const response = await request(route);
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get('content-type'), /text\/html/, route);
    assert.equal(await response.text(), index, route);
  }
  const asset = index.match(/<script[^>]+src="([^"]+)"/)?.[1];
  assert.ok(asset, 'The built page must reference its JavaScript bundle');
  const assetResponse = await request(asset);
  assert.equal(assetResponse.status, 200);
  assert.match(assetResponse.headers.get('content-type'), /javascript/);
  assert.ok((await assetResponse.text()).length > 0);

  for (const file of ['/branding/nhci-green.svg', '/branding/nhci-white.svg', '/templates/momah-ar.pptx', '/templates/momah-en.pptx', '/samples/exclusion-upload-sample.xlsx']) {
    const res = await request(file);
    assert.equal(res.status, 200, file);
    assert.doesNotMatch(res.headers.get('content-type'), /text\/html/, file);
    assert.ok((await res.arrayBuffer()).byteLength > 0, file);
  }
  const anonymous = await request('/api/meta');
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).error, 'unauthenticated');
  let token;
  async function json(route, options = {}) {
    const headers = { ...options.headers };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await request(route, { ...options, headers });
    assert.equal(response.status, 200, `${route} must reach the API, not return 405`);
    assert.match(response.headers.get('content-type'), /application\/json/, `${route} must not return SPA HTML`);
    return response.json();
  }
  const login = await json('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'demo', password: 'demo123' })
  });
  assert.ok(login.token, 'The isolated fixture should sign in');
  token = login.token;
  const meta = await json('/api/meta');
  assert.match(meta.today, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(meta.counts.invoicesTotal > 0);
  if (testTahseel) {
    assert.equal(meta.primarySource,'TAHSEEL');
    assert.equal(meta.counts.invoicesTotal,1);
    const scope={from:'2020-02-01',to:'2020-02-28'};
    const post=(path,body)=>json(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,...body})});
    const checks=(await post('/api/quality',{})).tahseelReconciliation;
    assert.equal(checks.rejected.amountSar,12.50);
    assert.equal(checks.source.amountSar,112.50);
    assert.equal(checks.reconciled,true);
    const byContract=await post('/api/list',{filters:{tahseelContract:'CT'}});
    assert.equal(byContract.total,1);
    assert.equal(byContract.sums.collected,100);
    const muni = 'Riyadh Amanah|MREF-001-001';
    const local = await post('/api/snapshot',{scope:{...scope,amanah:'Riyadh Amanah',muni}});
    assert.equal(local.totals.gross,100);
    assert.equal(local.receivedInPeriod.byMunicipality[muni],100);
    const sibling = await post('/api/list',{scope:{...scope,amanah:'Riyadh Amanah',muni:'Riyadh Amanah|MREF-001-002'}});
    assert.equal(sibling.total,0);
    for (const id of ['000101','000202']) {
      const detail=await post('/api/invoice',{id});
      assert.equal(detail.rec.id,byContract.rows[0].id);
      assert.equal(detail.rec.tahseel.evidence.length,2);
      assert.equal(detail.rec.municipalityKey,muni);
      assert.equal(detail.rec.municipalitySourceSystem,'NCGR Tahseel');
      assert.equal(detail.derived.collected,100);
    }
    console.log('Tahseel HTTP passed with both direct keys and the contract filter.');
  }
  const cases = await json('/api/sanad-cases');
  assert.ok(Array.isArray(cases.cases));

  for (const scope of [
    { from: meta.period.from, to: meta.period.to },
    { from: meta.period.priorFrom, to: meta.period.priorTo }
  ]) {
    const snapshot = await json('/api/snapshot', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope })
    });
    assert.equal(snapshot.scope.from, scope.from);
    assert.equal(snapshot.scope.to, scope.to);
    assert.equal(snapshot.equation.ok, true);
    assert.ok(snapshot.totals);
  }
  const missing = await request('/api/not-a-route', { headers: { Authorization: 'Bearer ' + token } });
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'not_found' });
  console.log('Deployment smoke passed: SPA routes, JS asset, GET metadata/cases, POST current/prior snapshots, JSON API 404.');
  console.log(`Isolated build: ${runtime}`);
  if (process.env.UI_PLAYWRIGHT_MODULE) {
    const { checkRoutes } = await import('./deployment-routes.mjs');
    await checkRoutes(base, process.env.UI_PLAYWRIGHT_MODULE);
  }
} finally {
  if (child.exitCode === null) child.kill();
  await exited;
}
