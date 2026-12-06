import { useEffect, useState } from 'react';

// Canvas cannot inherit SVG/CSS currentColor. Read the same tokens as the SVG
// renderer and redraw when the application's appearance changes.
export function useChartTheme() {
  const [theme, setTheme] = useState({ text: '#4D5761', grid: '#E5E7EB' });
  useEffect(() => {
    const read = () => { const css = getComputedStyle(document.documentElement); setTheme({ text: css.getPropertyValue('--txt-mute').trim() || '#4D5761', grid: css.getPropertyValue('--line').trim() || '#E5E7EB' }); };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => observer.disconnect();
  }, []);
  return theme;
}
