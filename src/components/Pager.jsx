import GlyphIcon from './GlyphIcon';
import React from 'react';
import { useL } from '../utils/bi';

export function pageItems(page, pages) {
  const selected = Math.max(0, Math.min(pages - 1, page));
  const shown = new Set([0, pages - 1, selected - 1, selected, selected + 1]);
  if (selected < 3) [1, 2, 3].forEach((n) => shown.add(n));
  if (selected > pages - 4) [pages - 2, pages - 3, pages - 4].forEach((n) => shown.add(n));
  const numbers = [...shown].filter((n) => n >= 0 && n < pages).sort((a, b) => a - b);
  const items = [];
  numbers.forEach((n, i) => { if (i && n - numbers[i - 1] > 1) items.push(`gap-${n}`); items.push(n); });
  return items;
}

// Page numbers use the RTL reading order; only directional icons are mirrored.
export default function Pager({ page, total, size, onPage, label = '' }) {
  const { L, count } = useL();
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.max(0, Math.min(pages - 1, page));
  if (total <= size) return null;
  return (
    <nav className="list-pager" aria-label={`${L('Pages', 'الصفحات')}${label ? ` — ${label}` : ''}`}>
      <div className="list-pager__pages">
        <button type="button" className="list-pager__button" aria-label={L('Previous page', 'الصفحة السابقة')} disabled={current === 0} onClick={() => onPage(current - 1)}><GlyphIcon glyph="‹" /></button>
        {pageItems(current, pages).map((n) => typeof n === 'number'
          ? <button type="button" key={n} className="list-pager__button" aria-label={`${L('Page', 'الصفحة')} ${count(n + 1)}`} aria-current={n === current ? 'page' : undefined} onClick={() => onPage(n)}>{count(n + 1)}</button>
          : <span key={n} className="list-pager__gap" aria-hidden="true">…</span>)}
        <button type="button" className="list-pager__button" aria-label={L('Next page', 'الصفحة التالية')} disabled={current === pages - 1} onClick={() => onPage(current + 1)}><GlyphIcon glyph="›" /></button>
      </div>
      <span className="list-pager__range">{L('Results', 'النتائج')} <bdi dir="ltr">{count(current * size + 1)}–{count(Math.min(total, (current + 1) * size))} / {count(total)}</bdi></span>
    </nav>
  );
}
