import React from 'react';
import AppIcon from './AppIcon';

// A single ascending bar family for performance levels. Legacy symbols remain
// in exported data and accessible descriptions; the UI uses Hugeicons vectors.
export const performanceIconName = (glyph) => ({
  '▼▼': 'level-very-low', '▼': 'level-low', '◐': 'level-medium',
  '✓': 'level-high', '○': 'level-unavailable', '▲': 'up', '▽': 'down'
}[String(glyph || '').trim()] || 'level-unavailable');

export default function PerformanceIcon({ glyph, size = 16, ...props }) {
  return <AppIcon name={performanceIconName(glyph)} size={size} {...props} />;
}
