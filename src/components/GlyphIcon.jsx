import React from 'react';
import AppIcon from './AppIcon';

// Legacy data and exports keep their textual symbols. The UI renders the shared vector family.
const names = { '▼▼': 'down-double', '▼': 'down', '▲': 'up', '◐': 'medium', '✓': 'check', '✔': 'check', '○': 'unavailable', '✕': 'close', '✖': 'close', '✗': 'close', '⚠': 'risk', '!': 'risk', 'ℹ': 'info', '⋯': 'more', '▾': 'chevron', '▸': 'right', '▴': 'up', '↻': 'refresh', '＋': 'plus', '■': 'stop', '➤': 'send', '↰': 'send', '←': 'left', '→': 'right' };
export default function GlyphIcon({ glyph, size = 16, ...props }) {
  const navigation = { '›': 'next', '‹': 'previous', '«': 'first', '»': 'last', 'ⓘ': 'info' };
  return <AppIcon name={navigation[String(glyph).trim()] || (String(glyph).trim() === '▽' ? 'down' : names[String(glyph).trim()]) || 'unavailable'} size={size} {...props} />;
}
