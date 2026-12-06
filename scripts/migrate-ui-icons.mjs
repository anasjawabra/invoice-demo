// Only literal decorative glyphs in JSX children are migrated. Prose, data,
// identifiers, attributes, formulas, SVG charts and conditional tests are kept.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, dirname } from 'node:path';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
const traverse = traverseModule.default || traverseModule;
const write = process.argv.includes('--write');
const map = { '✓': 'check', '✔': 'check', '×': 'close', '✕': 'close', '▾': 'down', '▴': 'up', '▸': 'expand', '←': 'left', '→': 'right', '!': 'warning', '?': 'help' };
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map((e) => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))).flat();
}
const changed = [];
for (const path of await files('src')) {
  if (!path.endsWith('.jsx') || /UI(?:Icon|Symbol)\.jsx$/.test(path)) continue;
  const source = await readFile(path, 'utf8'); const edits = [];
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  traverse(ast, {
    JSXText(p) {
      const name = map[p.node.value.trim()];
      if (name) edits.push({ start: p.node.start, end: p.node.end, value: `<UISymbol name="${name}" />` });
    },
    StringLiteral(p) {
      const name = map[p.node.value.trim()];
      if (!name) return;
      const container = p.findParent((x) => x.isJSXExpressionContainer());
      if (!container || container.parentPath.isJSXAttribute()) return;
      // Only a direct child value or a conditional branch can be an icon.
      if (!(p.parentPath.isJSXExpressionContainer() || (p.parentPath.isConditionalExpression() && p.key !== 'test'))) return;
      edits.push({ start: p.node.start, end: p.node.end, value: `<UISymbol name="${name}" />` });
    }
  });
  if (!edits.length) continue;
  let next = edits.sort((a, b) => b.start - a.start).reduce((s, e) => s.slice(0, e.start) + e.value + s.slice(e.end), source);
  let importPath = relative(dirname(path), 'src/components/UISymbol').replaceAll('\\', '/');
  if (!importPath.startsWith('.')) importPath = './' + importPath;
  next = `import UISymbol from '${importPath}';\n` + next;
  changed.push({ path, icons: edits.length });
  if (write) await writeFile(path, next);
}
console.log(JSON.stringify({ mode: write ? 'write' : 'check', changed }, null, 2));
