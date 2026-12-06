// Audit all source modules, including dormant screens, data strings and CSS.
// Usage: node scripts/audit-ui-icons.mjs [--baseline=path/to/source-snapshot.json]
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
import postcss from 'postcss';
import * as hugeicons from '@hugeicons/core-free-icons';
const traverse = traverseModule.default || traverseModule;
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
const baseline = process.argv.find(a => a.startsWith('--baseline='))?.slice(11);
const sources = baseline ? JSON.parse(readFileSync(baseline, 'utf8')) : Object.fromEntries(walk('src').filter(f => /\.(jsx?|css|svg|json)$/.test(f)).map(f => [f, readFileSync(f, 'utf8')]));
const chartFiles = new Map([
  ['src/components/ProvinceMap.jsx', 'Data-driven KSA province boundaries'],
  ['src/components/revenue/ProvinceMap.jsx', 'Data-driven KSA province boundaries'],
  ['src/components/insights/RevenueAnalysis.jsx', 'Monthly revenue bar chart'],
  ['src/pages/Dashboard.jsx', 'Numeric gauge'],
]);
const chartFunctions = new Map([
  ['src/components/ProvinceMap.jsx', 'ProvinceMap'],
  ['src/components/revenue/ProvinceMap.jsx', 'ProvinceMap'],
  ['src/components/insights/RevenueAnalysis.jsx', 'TrendBars'],
  ['src/pages/Dashboard.jsx', 'RingGauge'],
]);
const pictograms = /[\u2300-\u23ff\u25a0-\u27ff\u{1f000}-\u{1ffff}↺↳]/u;
const isolatedIcon = /^[×✕✓✔✗✖▾▴▸◂✦◎↺↳▲▼■›‹←→↑↓!?]$/u;
const cssAssets = new Map([['src/assets/arrow-down-01.svg', hugeicons.ArrowDown01Icon], ['src/assets/calendar-03.svg', hugeicons.Calendar03Icon]]);
const findings = [], imports = [], dataGraphics = [], textNotation = [];
const issue = (file, line, kind, value) => findings.push({ file, line, kind, value: value?.slice(0, 160) });
for (const [file, source] of Object.entries(sources)) {
  if (/\.jsx?$/.test(file)) {
    traverse(parse(source, { sourceType: 'module', plugins: ['jsx'] }), {
      ImportDeclaration(p) {
        const name = p.node.source.value;
        if (name === '@hugeicons/core-free-icons') for (const spec of p.node.specifiers) {
          const icon = spec.imported?.name;
          if (!icon || !Array.isArray(hugeicons[icon])) issue(file, p.node.loc.start.line, 'unverified-icon-import', icon);
          else imports.push({ file, icon });
        }
        else if (/lucide|react-icons|fontawesome|material-icons|heroicons|feather/i.test(name)) issue(file, p.node.loc.start.line, 'other-icon-library', name);
        else if (name === '@hugeicons/react' && file !== 'src/components/UIIcon.jsx') issue(file, p.node.loc.start.line, 'bypassed-shared-renderer', name);
      },
      JSXOpeningElement(p) {
        if (p.node.name.name !== 'svg') return;
        const owner = p.findParent(q => q.isFunctionDeclaration())?.node.id?.name;
        if (chartFunctions.has(file) && chartFunctions.get(file) === owner && !dataGraphics.some(g => g.file === file)) dataGraphics.push({ file, line: p.node.loc.start.line, reason: chartFiles.get(file) });
        else issue(file, p.node.loc.start.line, 'hand-drawn-svg', source.slice(p.node.start, p.node.end));
      },
      enter(p) {
        if (!['StringLiteral', 'JSXText', 'TemplateElement'].includes(p.node.type)) return;
        const value = p.node.type === 'TemplateElement' ? p.node.value.raw : p.node.value;
        if (pictograms.test(value)) issue(file, p.node.loc.start.line, 'pictographic-character', value.trim());
        else if (p.node.type === 'JSXText' && isolatedIcon.test(value.trim())) issue(file, p.node.loc.start.line, 'character-icon', value.trim());
        else if (/[←→]/.test(value) && p.findParent(q => q.isJSXElement() && ['button', 'Link', 'NavLink', 'a'].includes(q.node.openingElement.name.name))) issue(file, p.node.loc.start.line, 'navigation-arrow-in-text', value);
        else if (/[←→↔›‹×]/.test(value)) textNotation.push({ file, line: p.node.loc.start.line, value: value.trim().slice(0, 120) });
        if (value.includes('<svg') && file !== 'src/utils/chartDraw.js') issue(file, p.node.loc.start.line, 'embedded-svg-string', value);
      },
    });
  } else if (file.endsWith('.json')) {
    const inspect = value => {
      if (typeof value === 'string' && pictograms.test(value)) issue(file, 1, 'translation-character-icon', value);
      else if (value && typeof value === 'object') Object.values(value).forEach(inspect);
    };
    inspect(JSON.parse(source));
  } else if (file.endsWith('.css')) {
    postcss.parse(source, { from: file }).walkDecls(d => {
      if (d.prop === 'content' && (pictograms.test(d.value) || /[›‹×←→]/.test(d.value))) issue(file, d.source.start.line, 'css-character-icon', d.value);
      if (/data:image\/svg/i.test(d.value)) issue(file, d.source.start.line, 'inline-css-svg', d.value);
    });
  } else if (file.endsWith('.svg')) {
    const expected = cssAssets.get(file);
    if (!expected) issue(file, 1, 'unregistered-svg-asset', source);
    else if (expected.some(([, attrs]) => !source.includes(`d="${attrs.d}"`)) || (source.match(/<path\b/g) || []).length !== expected.length || [...source.matchAll(/<([a-z][a-z0-9]*)\b/g)].some(m => !['svg', 'path'].includes(m[1]))) issue(file, 1, 'asset-shape-mismatch', source);
  }
}
if (!/input\[type='date'\]::-webkit-calendar-picker-indicator\s*\{[^}]*calendar-03\.svg/.test(sources['src/styles/ui-completion.css'] || '')) issue('src/styles/ui-completion.css', 1, 'native-date-icon', 'Expected the verified Hugeicons calendar asset on the native picker indicator.');
const report = { files: Object.keys(sources).length, iconImports: imports, dataGraphics, textNotation, findings,
  exceptions: ['public/favicon.svg: product IB wordmark, not a control icon', 'Uploaded previews and report charts: document/data content', 'Native form controls, CSS spinners/dots and chart legends: control/data presentation', 'Arithmetic, date ranges and prose hierarchy notation: text, not pictograms'] };
const out = process.env.UI_ICON_AUDIT_OUTPUT || '.audit-artifacts/2026-11-01-icons';
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/${baseline ? 'source-before-audit' : 'source-audit'}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ files: report.files, verifiedIconImports: imports.length, dataGraphics: dataGraphics.length, findings }, null, 2));
if (findings.length) process.exitCode = 1;
