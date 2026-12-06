import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = '.audit-artifacts/2026-10-25-query-streaming';
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const cold = await json(`${root}/responsiveness.json`); assert.equal(cold.passed, true);
const performance = await json(`${root}/sustained/performance.json`); assert.equal(performance.passed, true);
const browser = await json(`${root}/browser-final/results.json`); assert.equal(browser.errors.length, 0); assert.ok(browser.results.every((row) => row.passed));
const large = browser.results.find((row) => row.bytes); assert.ok(large.bytes > 32 * 1024 ** 2); assert.equal(large.objectUrlCalls, 0);
const suites = [];
for (const [dir, name] of [['export-delivery', 'results.json'], ['lifecycle', 'results.json'], ['pages-verified', 'regressions.json']]) {
  const file = `${root}/${dir}/${name}`; const report = await json(file);
  assert.ok(report.results.every((row) => row.passed)); assert.equal((report.errors || []).length, 0);
  suites.push({ file, passed: report.results.length });
}
for (const [file, expected] of [
  ['tmp/query-stream-data-final.log', /45 cold query comparisons/],
  ['tmp/query-stream-full-tests.log', /151 tests passed/],
  ['tmp/query-stream-build-delivery.log', /built in/],
  ['tmp/query-check.log', /no undefined identifiers/],
]) {
  const contents = await readFile(file, 'utf8'); assert.match(contents, expected); assert.doesNotMatch(contents, /ERR_ASSERTION|Traceback|^FAIL /m);
}
const referenceFiles = await json('tmp/project-references/manifest.json');
const files = [];
for (const file of ['server/lists.js', 'server/api.js', 'src/components/CsvExport.jsx', 'src/utils/saveCsv.js', 'package.json', 'package-lock.json', 'dist/index.html', 'dist-server/server.mjs', 'api/_handler.mjs']) {
  const data = await readFile(file); files.push({ file, sha256: createHash('sha256').update(data).digest('hex') });
}
const summary = { generatedAt: new Date().toISOString(), cold: { ...cold, pings: undefined }, performance: { ...performance, runs: undefined }, browserScenarios: browser.results.filter((row) => !row.bytes).length, largeFile: { bytes: large.bytes, rows: large.rows, ms: large.ms, objectUrlCalls: 0 }, pickerTest: browser.filePicker, suites, referenceFiles, files, productionIntegrationComplete: false };
await writeFile(`${root}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ maxPingMs: cold.maxPingMs, eventLoopMaxMs: cold.eventLoopMaxMs, browserScenarios: summary.browserScenarios, largeFileBytes: large.bytes, sustainedRequests: performance.sustainedRequests }));
