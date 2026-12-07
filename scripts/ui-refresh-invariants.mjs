import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
import generateModule from '@babel/generator';
const traverse = traverseModule.default || traverseModule;
const generate = generateModule.default || generateModule;
const out = '.test-build/ui-refresh-20261206';
const baseline = JSON.parse(await readFile(`${out}/before-hashes.json`));
const allowed = ['src/main.jsx', 'src/components/Layout.jsx', 'src/components/header/AppHeader.jsx'];
const changed = [];
for (const [path, before] of Object.entries(baseline)) {
  const after = createHash('sha256').update(await readFile(path)).digest('hex');
  if (after !== before) changed.push(path);
}
assert.deepEqual(changed.sort(), allowed.sort(), 'Only the three presentation entry points may change');
function signals(source) {
  const hooks = [], events = [], controls = [];
  traverse(parse(source, { sourceType: 'module', plugins: ['jsx'] }), {
    CallExpression(p) { const c = p.node.callee; if (c.type === 'Identifier' && /^use[A-Z]/.test(c.name)) hooks.push(generate(p.node).code); },
    JSXAttribute(p) { if (/^on[A-Z]/.test(p.node.name.name || '')) events.push(generate(p.node).code); },
    JSXOpeningElement(p) { if (!['input','textarea','select','button','a','Link','NavLink'].includes(p.node.name.name)) return; controls.push(p.node.attributes.filter(a => a.type === 'JSXAttribute' && /^(value|checked|disabled|href|to|accept|multiple|required|min|max|type|name)$/.test(a.name.name)).map(a => generate(a).code)); }
  });
  return { hooks, events, controls };
}
for (const path of allowed) {
  const original = execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8' });
  assert.ok([original, original.replace(/\r?\n/g, '\r\n')].some(s => createHash('sha256').update(s).digest('hex') === baseline[path]), 'Git source must match the actual pre-work snapshot (LF or CRLF)');
  assert.deepEqual(signals(await readFile(path, 'utf8')), signals(original), `${path}: handlers/hooks/controls must not change`);
}
const clean = value => JSON.parse(JSON.stringify(value).replace(/([?&]access_token=)[^&"\\]+/g, '$1[redacted]'));
const before = clean(JSON.parse(await readFile(`${out}/before-routes.json`)));
const after = clean(JSON.parse(await readFile(`${out}/after-routes.json`)));
// Redact session-specific download credentials from the local evidence as well.
await writeFile(`${out}/before-routes.json`, JSON.stringify(before, null, 2));
await writeFile(`${out}/after-routes.json`, JSON.stringify(after, null, 2));
const parity = before.results.map(b => {
  const a = after.results.find(r => r.route === b.route && r.mode === b.mode);
  assert.ok(a, `Missing route: ${b.route}`);
  assert.deepEqual(a.headings, b.headings, `${b.route}: headings`);
  const normalizeActions = actions => actions.map(v => ({ ...v, text: v.text.replace(/(آخر قراءة: )\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g, '$1[read time]') }));
  assert.ok(JSON.stringify(normalizeActions(a.actions)) === JSON.stringify(normalizeActions(b.actions)), `${b.route}: actions, destinations and disabled states`);
  assert.equal(a.textLength, b.textLength, `${b.route}: content length`);
  return { route: b.route, headings: true, actions: true, textLength: true };
});
const report = { unchangedFiles: Object.keys(baseline).length - changed.length, changedPresentationFiles: changed, behaviorSignalsUnchanged: true, parity, browserChecks: after.results.length, browserErrors: after.errors, overflows: after.results.filter(r => r.overflow).map(r => ({ route: r.route, mode: r.mode })) };
await writeFile(`${out}/invariants.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, parity: `${parity.length} routes preserved` }, null, 2));
assert.equal(report.browserErrors.length, 0);
assert.equal(report.overflows.length, 0);
