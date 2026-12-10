import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import GlyphIcon from '../src/components/GlyphIcon.jsx';
import BrandMark from '../src/components/BrandMark.jsx';
import PerformanceIcon from '../src/components/PerformanceIcon.jsx';

const cases = { '▼▼': 'down-double', '▼': 'down', '▽': 'down', '▲': 'up', '◐': 'medium', '✓': 'check', '○': 'unavailable', '✕': 'close', '⚠': 'risk', '↻': 'refresh', '➤': 'send' };
for (const [glyph, name] of Object.entries({ '▼▼':'level-very-low', '▼':'level-low', '◐':'level-medium', '✓':'level-high', '○':'level-unavailable' })) {
  const html = renderToStaticMarkup(React.createElement(PerformanceIcon, { glyph }));
  assert(html.includes(`data-app-icon="${name}"`) && html.includes('<svg'), `${glyph}: use the corresponding Hugeicons level`);
  assert(html.includes('aria-hidden="true"'), 'the adjacent text supplies the status meaning');
}
for (const [glyph, name] of Object.entries(cases)) {
  const html = renderToStaticMarkup(React.createElement(GlyphIcon, { glyph }));
  assert(html.includes(`data-app-icon="${name}"`));
  assert(html.includes('width="16"') && html.includes('height="16"'));
  assert(html.includes('aria-hidden="true"'));
  assert(!html.includes(`>${glyph}<`), 'UI indicators use vectors');
}
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (file.endsWith('.jsx') && !file.endsWith('ProvinceMap.jsx')) {
      const source = fs.readFileSync(file, 'utf8');
      const chartTags = [...source.matchAll(/<svg\b[^>]*>/g)].map(m => m[0]);
      const chartPattern = {
        'Dashboard2.jsx': /className="d2-(timeline|donut|ring|area-key)"/,
        'RevenueExecutive.jsx': /viewBox="0 0 110 67"/,
        'RevenueBreakdowns.jsx': /viewBox="0 0 160 160"/,
        'RevenueSources.jsx': /className="rm-source-donut"/,
        'RevenueTrends.jsx': /className="rm-trend-plot"/,
      }[path.basename(file)];
      for (const tag of chartTags) assert(chartPattern?.test(tag) && /aria-(label|hidden)=/.test(tag), file + ': interface icons use AppIcon; only labeled data charts may use SVG');
    }
    else if (file.endsWith('.css')) assert(!/\bcontent\s*:\s*['"]\s*[✓✕×!ⓘ•–▾▸›‹◂←→]/u.test(fs.readFileSync(file, 'utf8')), `${file}: use shared vector assets for pseudo-element icons`);
  }
}
scan('src');
const favicon = fs.readFileSync('public/branding/nhci-green.svg', 'utf8');
assert(favicon.includes('#1D664F') && favicon.includes('viewBox="0 0 142 75"'));
assert(fs.readFileSync('index.html', 'utf8').includes('/branding/nhci-green.svg'));
assert(fs.existsSync('public/branding/nhci-white.svg'));
const brand = renderToStaticMarkup(React.createElement(BrandMark));
assert(brand.includes('aria-label="NHCI"') && brand.includes('/branding/nhci-green.svg') && brand.includes('/branding/nhci-white.svg'));
assert(fs.readFileSync('src/pages/Login.jsx', 'utf8').includes('<PublicLoginShell'), 'login uses the shared branded public shell');
for (const file of ['src/finance/components/PublicLoginShell.jsx', 'src/finance/components/SystemHeader.jsx']) {
  const source = fs.readFileSync(file, 'utf8');
  assert(source.includes('<BrandMark') && !/>IB</.test(source), file);
}
console.log('Icon family, semantic mapping, dimensions, accessibility, source coverage and favicon checks passed.');
