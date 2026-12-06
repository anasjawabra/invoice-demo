import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = '.audit-artifacts/2026-10-25-hardening';
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const suites = [];
for (const dir of ['pages', 'journeys', 'inputs', 'exports-ui', 'navigation-final', 'history-final', 'access', 'org-scope', 'keyboard', 'lifecycle', 'resilience', 'uploads']) {
  const file = `${base}/${dir}/${dir === 'pages' ? 'regressions.json' : 'results.json'}`;
  const report = await json(file); const rows = report.results;
  assert.ok(Array.isArray(rows) && rows.length > 0, file);
  assert.ok(rows.every((row) => row.passed !== false && (row.passed || row.validPreview || row.rejected)), file);
  assert.equal((report.errors || report.runtimeErrors || []).length, 0, file);
  suites.push({ file, passed: rows.length });
}
const audit = await json('tmp/hardening-audit-final.json');
assert.equal(audit.auditReportVersion, 2); assert.equal(audit.metadata.vulnerabilities.total, 0);
const performance = await json(`${base}/performance.json`); assert.equal(performance.passed, true);
const inspection = await json(`${base}/export-files/inspection.json`);
assert.equal(inspection.length, 6);
for (const item of inspection) { assert.equal(item.missing.docx.length + item.missing.pptx.length + item.slideBounds.length, 0); }
const entries = await json(`${base}/production-entrypoints.json`); assert.equal(entries.length, 2); assert.ok(entries.every((row) => row.denied));
for (const file of ['tmp/hardening-tests-final.log', 'tmp/hardening-foundation-tests.log', 'tmp/hardening-build-verified.log', 'tmp/hardening-check.log', 'tmp/hardening-lifecycle-final.log', 'tmp/hardening-export-parity-check.log']) {
  const text = await readFile(file, 'utf8'); assert.doesNotMatch(text, /ERR_ASSERTION|undefined identifier "|Traceback|^FAIL /m, file);
}
const files = [];
for (const file of ['package.json', 'package-lock.json', 'server/api.js', 'server/csvStream.js', 'server/runtimeMode.js', 'server/standalone.js', 'static-server.mjs', 'src/main.jsx', 'src/data/fileBudget.js', 'src/data/readImportFile.js', 'src/data/importWorker.js', 'src/data/docText.js', 'src/data/docxText.js', 'src/data/pdfText.js', 'src/pages/DataSources.jsx', 'dist/index.html', 'dist-server/server.mjs', 'api/_handler.mjs']) {
  const content = await readFile(file); files.push({ file, bytes: content.length, sha256: createHash('sha256').update(content).digest('hex') });
}
const summary = { generatedAt: new Date().toISOString(), runtime: process.version, suites, uiPassed: suites.reduce((n, row) => n + row.passed, 0), audit: audit.metadata.vulnerabilities, performance: { ...performance, runs: undefined }, exportCases: inspection.length, productionEntrypoints: entries, productionIntegrationComplete: false, remaining: ['Identity service and trusted grants', 'Business database and attachment storage', 'Target environment integration and recovery'], files };
await writeFile(`${base}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ uiPassed: summary.uiPassed, auditTotal: summary.audit.total, exportCases: summary.exportCases, productionIntegrationComplete: false }));
