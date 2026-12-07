import React from 'react';
import GlyphIcon from '../GlyphIcon';
import AppIcon from '../AppIcon';

// Pure, reusable KSA province SVG map. Callers own all the data/colouring/selection logic (fillFor / titleFor / selectedIso / onSelect); this component only draws.
//   fillFor(p) → colour | 'none-pattern'      titleFor(p) → the accessible name + native tooltip (carries the value, so colour is never the only cue)
//   labelFor(p) → { name, value?, x?, y? } | null; compact name and optional percentage
//   isInert(p)  → true for a region with no data of the viewer's scope: drawn muted, not focusable, no tooltip
//   defs        → extra <defs> children (e.g. the hatch pattern of an unavailable value)      height → optional CSS height of the drawing
export default function ProvinceMap({ provinces, viewBox, fillFor, selectedIso, onSelect, titleFor, labelFor, onHover, isInert, inertFill, defs, overlay, height, label }) {
  const inert = (p) => !!(isInert && isInert(p));
  return (
    <svg viewBox={viewBox} style={{ width: '100%', height: height || 'auto', display: 'block' }} role="group" aria-label={label}>
      {defs ? <defs>{defs}</defs> : null}
      {provinces.map((p) => (inert(p) ? (
        <path key={p.iso} d={p.path} fill={inertFill || 'var(--surface-2, #F3F4F6)'} stroke="var(--line-strong)" strokeWidth={1} strokeLinejoin="round" aria-hidden="true" />
      ) : (
        <path
          key={p.iso}
          d={p.path}
          fill={fillFor(p)}
          stroke={selectedIso === p.iso ? 'var(--primary)' : 'var(--line-strong)'}
          strokeWidth={selectedIso === p.iso ? 3 : 1}
          strokeLinejoin="round"
          style={{ cursor: 'pointer' }}
          onClick={() => onSelect(p.iso)}
          onMouseEnter={onHover ? () => onHover(p.iso) : undefined}
          onMouseLeave={onHover ? () => onHover(null) : undefined}
          onFocus={onHover ? () => onHover(p.iso) : undefined}
          onBlur={onHover ? () => onHover(null) : undefined}
          tabIndex={0}
          role="button"
          aria-pressed={selectedIso === p.iso}
          aria-label={titleFor(p)}
          data-iso={p.iso}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p.iso); } }}
        >
          <title>{titleFor(p)}</title>
        </path>
      )))}
      {overlay}
      {labelFor && provinces.map((p) => { if (inert(p)) return null; const t = labelFor(p); return t ? (
        <MapLabel key={`l-${p.iso}`} province={p} label={t} />) : null; })}
    </svg>
  );
}

function MapLabel({ province: p, label: t }) {
  const x = t.x ?? p.cx; const y = t.y ?? p.cy;
  const match = /^(▼▼|▼|▽|▲|◐|✓|○)\s*/.exec(t.name || '');
  const name = match ? t.name.slice(match[0].length) : t.name;
  const iconSize = name ? 24 : 18;
  const iconX = name ? x - Math.min(120, name.length * 4.5) - 24 : x - iconSize / 2;
  return <g pointerEvents="none" aria-hidden="true" className="ins-map__label" data-label-iso={p.iso} style={{ color: t.ink || '#111927' }}>
    {match && (t.icon ? <AppIcon name={t.icon} x={iconX} y={y - 16} size={iconSize} /> : <GlyphIcon glyph={match[1]} x={iconX} y={y - 16} size={iconSize} />)}
    {(name || t.value) && <text className="ins-map__label" x={x} y={y} textAnchor="middle" style={{ fontSize: 17, fontWeight: 700, fill: t.ink || '#111927', paintOrder: 'stroke', stroke: t.halo || 'rgba(255,255,255,.7)', strokeWidth: 1.5, strokeLinejoin: 'round' }}>
      {name && <tspan x={x + (match ? 8 : 0)} dy={t.value ? '-0.2em' : '0.3em'}>{name}</tspan>}
      {t.value && <tspan x={x} dy={name ? '1.25em' : '1.1em'} direction="ltr" style={{ fontSize: 15, fontWeight: 500, unicodeBidi: 'isolate' }}>{t.value}</tspan>}
    </text>}
  </g>;
}
