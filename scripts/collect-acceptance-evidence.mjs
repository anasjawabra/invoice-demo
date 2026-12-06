// Collect existing acceptance evidence; this does not exercise or change the application.
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const root = process.cwd();
const out = '.audit-artifacts/2026-10-25-acceptance';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const suites = [];
for (const name of (await readdir('.audit-artifacts/2026-10-25-exports')).filter((name) => name.endsWith('-final')).sort()) {
  const folder = `.audit-artifacts/2026-10-25-exports/${name}`;
  const file = `${folder}/${name === 'previous-ui-final' ? 'regressions.json' : 'results.json'}`;
  const data = await json(file);
  if (!Array.isArray(data.results) || !Array.isArray(data.errors)) throw new Error(`Incomplete evidence: ${file}`);
  suites.push({ file, cases: data.results.length, failed: data.results.filter((r) => r.passed !== true).length, errors: data.errors.length, sha256: hash(await readFile(file)) });
}
const matrixFile = `${out}/matrix/report.json`; const matrix = await json(matrixFile);
const matrixProblems = matrix.results.filter((r) => r.failed || r.overflow?.length || r.unnamed?.length || !r.fontsLoaded);
const baseRoutes = ['/insights', '/planning', '/enforcement', '/exclusions', '/products', '/invoices', '/collection', '/contracts', '/risk', '/settings/data-sources', '/settings/data-quality', '/settings/metrics', '/smart-reports'];
const missingConfigurations = [];
for (const width of [375, 768, 1280, 1440]) for (const mode of [{ lang: 'en', theme: 'light' }, { lang: 'ar', theme: 'light' }, ...([375, 1440].includes(width) ? [{ lang: 'ar', theme: 'dark' }] : [])]) {
  for (const route of baseRoutes) if (!matrix.results.some((r) => r.width === width && r.lang === mode.lang && r.theme === mode.theme && r.path === route && !r.failed)) missingConfigurations.push({ width, ...mode, route });
}
const testLog = await readFile('tmp/exports-tests.log', 'utf8');
const testMarkers = { platform: testLog.includes('151 tests passed'), chat: testLog.includes('chat workspace: 10 test groups passed'), focus: /tests 11\b/.test(testLog) && /fail 0\b/.test(testLog), exportData: testLog.includes('Export data passed:') };
const summary = {
  capturedAt: new Date().toISOString(), gitHead: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  note: 'HEAD is a reference only. This workspace contains uncommitted changes; source hashes identify the reviewed snapshot.',
  preview: 'http://127.0.0.1:4185', suites,
  interactions: { count: suites.reduce((n, s) => n + s.cases, 0), failed: suites.reduce((n, s) => n + s.failed, 0), runtimeErrors: suites.reduce((n, s) => n + s.errors, 0) },
  matrix: { file: matrixFile, sha256: hash(await readFile(matrixFile)), configurations: matrix.results.length, distinctPaths: [...new Set(matrix.results.map((r) => r.path))], widths: [...new Set(matrix.results.map((r) => r.width))], missingConfigurations, problems: matrixProblems, runtimeErrors: matrix.errors, accessibilityProblems: matrix.accessibility.filter((r) => r.violations.length), generatedReports: matrix.generated },
  testLog: { file: 'tmp/exports-tests.log', sha256: hash(await readFile('tmp/exports-tests.log')), markers: testMarkers },
  buildLogs: ['tmp/exports-build.log', 'tmp/exports-build-cache.log'],
  sourcePdf: await json(`${out}/source-pdf.json`),
};
const sources = [];
async function walk(folder) {
  for (const item of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.posix.join(folder, item.name);
    if (item.isDirectory()) await walk(file);
    else { const bytes = await readFile(file); sources.push({ file, bytes: bytes.length, sha256: hash(bytes) }); }
  }
}
await walk('src'); await walk('server'); await walk('tests'); await walk('scripts'); await walk('dist/assets');
for (const file of ['package.json', 'package-lock.json', 'index.html', 'index.js', 'vite.config.js', 'dist/index.html', 'dist-server/server.mjs', 'api/_handler.mjs']) {
  const bytes = await readFile(file); sources.push({ file, bytes: bytes.length, sha256: hash(bytes) });
}
await mkdir(out, { recursive: true });
await writeFile(`${out}/source-manifest.json`, JSON.stringify({ capturedAt: summary.capturedAt, root, files: sources }, null, 2));
summary.sourceManifest = { file: `${out}/source-manifest.json`, sha256: hash(await readFile(`${out}/source-manifest.json`)) };
await writeFile(`${out}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ interactions: summary.interactions, matrix: { configurations: matrix.results.length, distinctPaths: summary.matrix.distinctPaths.length, problems: matrixProblems.length, runtimeErrors: matrix.errors.length, accessibilityProblems: summary.matrix.accessibilityProblems.length }, sourceFiles: sources.length, output: out }, null, 2));
if (summary.interactions.count !== 98 || summary.interactions.failed || summary.interactions.runtimeErrors || missingConfigurations.length || matrixProblems.length || matrix.errors.length || summary.matrix.accessibilityProblems.length || matrix.generated.length !== 4 || matrix.generated.some((r) => !r.shown) || Object.values(testMarkers).some((found) => !found)) process.exitCode = 1;
