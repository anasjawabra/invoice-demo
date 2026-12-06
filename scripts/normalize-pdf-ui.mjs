// Presentation-only migration: CSS declarations and literal JSX style values.
// Dimensions, breakpoints, SVG geometry, dates and business objects are excluded.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
import postcss from 'postcss';

const traverse = traverseModule.default || traverseModule;
const write = process.argv.includes('--write');
const spaces = [[4, 'xs'], [8, 'md'], [12, 'lg'], [16, 'xl'], [20, '2xl'], [24, '3xl'], [32, '4xl'], [40, '5xl'], [48, '6xl'], [64, '7xl'], [80, '8xl'], [96, '9xl'], [128, '10xl'], [160, '11xl']];
const types = [[12, 'text-xs'], [14, 'text-sm'], [16, 'text-md'], [18, 'text-lg'], [20, 'text-xl'], [24, 'display-xs'], [30, 'display-sm'], [36, 'display-md'], [48, 'display-lg']];
const closest = (n, scale) => scale.reduce((a, b) => Math.abs(b[0] - n) <= Math.abs(a[0] - n) ? b : a);
const space = (n) => Number(n) === 0 ? '0' : `${Number(n) < 0 ? '-' : ''}var(--spacing-${closest(Math.abs(Number(n)), spaces)[1]})`;
const spaceValue = (n) => Number(n) < 0 ? `calc(${space(Math.abs(Number(n)))} * -1)` : space(n);
const type = (n) => `var(--${closest(Number(n), types)[1]})`;
const cssSpace = /^(?:gap|row-gap|column-gap|margin(?:-(?:top|right|bottom|left|inline(?:-start|-end)?|block(?:-start|-end)?))?|padding(?:-(?:top|right|bottom|left|inline(?:-start|-end)?|block(?:-start|-end)?))?)$/;
const jsxSpace = /^(?:gap|rowGap|columnGap|(?:margin|padding)(?:Top|Right|Bottom|Left|Inline|InlineStart|InlineEnd|Block|BlockStart|BlockEnd)?)$/;

function normalizeCss(source, path) {
  if (path.endsWith('variables.css')) return source;
  const root = postcss.parse(source);
  root.walkDecls((d) => {
    if (cssSpace.test(d.prop)) d.value = d.value.replace(/(-?\d+(?:\.\d+)?)px\b/g, (_, n) => spaceValue(n));
    if (d.prop === 'font-size' && /^\d+(?:\.\d+)?px$/.test(d.value)) d.value = type(parseFloat(d.value));
    if (d.prop === 'font-weight' && Number(d.value) > 700) d.value = '700';
  });
  return root.toString();
}
function normalizeJsx(source) {
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const edits = [];
  traverse(ast, { JSXAttribute(p) {
    if (p.node.name.name !== 'style' || p.node.value?.expression?.type !== 'ObjectExpression') return;
    for (const prop of p.node.value.expression.properties) {
      if (prop.type !== 'ObjectProperty' || prop.computed) continue;
      const key = prop.key.name || prop.key.value; const v = prop.value;
      let next;
      if (key === 'fontSize' && v.type === 'NumericLiteral') next = `'${type(v.value)}'`;
      else if (key === 'fontWeight' && v.type === 'NumericLiteral' && v.value > 700) next = '700';
      else if (jsxSpace.test(key) && v.type === 'NumericLiteral' && v.value !== 0) next = `'${spaceValue(v.value)}'`;
      else if (jsxSpace.test(key) && v.type === 'StringLiteral' && /-?\d+(?:\.\d+)?px\b/.test(v.value)) next = JSON.stringify(v.value.replace(/(-?\d+(?:\.\d+)?)px\b/g, (_, n) => spaceValue(n)));
      if (next !== undefined) edits.push({ start: v.start, end: v.end, next });
    }
  } });
  return edits.sort((a, b) => b.start - a.start).reduce((s, e) => s.slice(0, e.start) + e.next + s.slice(e.end), source);
}
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map((e) => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))).flat();
}
const changed = [];
for (const path of await files('src')) {
  if (!['.jsx', '.css'].includes(extname(path))) continue;
  const source = await readFile(path, 'utf8');
  const next = extname(path) === '.css' ? normalizeCss(source, path) : normalizeJsx(source);
  if (next !== source) { changed.push(path); if (write) await writeFile(path, next); }
}
console.log(JSON.stringify({ mode: write ? 'write' : 'check', changed }, null, 2));
