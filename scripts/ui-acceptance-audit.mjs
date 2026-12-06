// Presentation migration guard: compare handlers, hooks, and control values to the pre-work snapshot.
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
import generateModule from '@babel/generator';
const traverse = traverseModule.default || traverseModule;
const generate = generateModule.default || generateModule;
const out = '.test-build/final-ui';
await mkdir(out, { recursive: true });
async function files(dir) { const es = await readdir(dir, { withFileTypes: true }); return (await Promise.all(es.map(e => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name).replaceAll('\\', '/')]))).flat(); }
if (process.argv.includes('--snapshot')) {
  const snapshot = {};
  for (const p of await files('src')) if (/\.(jsx?|css)$/.test(p)) snapshot[p] = await readFile(p, 'utf8');
  await writeFile(`${out}/baseline.json`, JSON.stringify(snapshot));
  console.log(`Saved ${Object.keys(snapshot).length} source files`);
} else {
  const baseline = JSON.parse(await readFile(`${out}/baseline.json`, 'utf8'));
  const report = { changed: [], behaviorDifferences: [] };
  function signals(s) {
    const hooks = [], events = [], controls = [];
    traverse(parse(s, { sourceType: 'module', plugins: ['jsx'] }), {
      CallExpression(p) { const c = p.node.callee; if ((c.type === 'Identifier' && /^use[A-Z]/.test(c.name)) || (c.type === 'MemberExpression' && /^use[A-Z]/.test(c.property.name || ''))) hooks.push(generate(p.node).code); },
      JSXAttribute(p) { if (/^on[A-Z]/.test(p.node.name.name || '')) events.push(generate(p.node).code); },
      JSXOpeningElement(p) { if (!['input', 'textarea', 'select', 'button', 'Link', 'NavLink', 'a'].includes(p.node.name.name)) return; controls.push(p.node.attributes.filter(a => a.type === 'JSXAttribute' && /^(value|checked|disabled|href|to|accept|multiple|rows|required|min|max|maxLength|type|name)$/.test(a.name.name)).map(a => generate(a).code)); }
    });
    return { hooks, events, controls };
  }
  for (const [p, old] of Object.entries(baseline)) {
    const current = await readFile(p, 'utf8');
    if (current === old) continue;
    report.changed.push(p);
    if (/\.jsx?$/.test(p)) {
      const a = signals(old), b = signals(current);
      for (const key of Object.keys(a)) if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) report.behaviorDifferences.push({ path: p, signal: key });
    }
  }
  await writeFile(`${out}/behavior-audit.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.behaviorDifferences.length) process.exitCode = 1;
}
