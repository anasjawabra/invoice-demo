import { seriesColor } from '../../utils/chartColors';
import { useChartTheme } from './chartTheme';
// A bar chart whose amounts all share ONE unit (stated in the axis title); tooltips also show the exact SAR.
import React, { useMemo } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useAr } from '../../utils/useAr';
import { chartUnit, fmtSar } from '../../utils/money';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export default function UnitBar({ labels, series, height = 250, label }) {
  const { lang, isRtl } = useAr();
  const theme = useChartTheme();
  const cu = useMemo(() => chartUnit(series.flatMap((s) => s.values).filter((v) => v != null), lang), [series, lang]);
  const data = useMemo(() => ({ labels, datasets: series.map((s, i) => ({ label: s.label, data: s.values, backgroundColor: seriesColor({ ...s, categorical: !s.role && series.length > 1 }, i), borderRadius: 4 })) }), [labels, series]);
  const options = useMemo(() => ({ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', rtl: isRtl, labels: { color: theme.text, boxWidth: 12, font: { size: 11 } } }, tooltip: { rtl: isRtl, callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y == null ? '—' : cu.fmt(c.parsed.y)}`, afterLabel: (c) => (c.parsed.y == null ? '' : fmtSar(c.parsed.y)) } } }, scales: { x: { reverse: isRtl, grid: { display: false }, ticks: { color: theme.text, font: { size: 11 } } }, y: { grid: { color: theme.grid }, beginAtZero: true, title: { color: theme.text, display: true, text: cu.title, font: { size: 11 } }, ticks: { color: theme.text, callback: (v) => cu.tick(v) } } } }), [cu, isRtl, theme]);
  return <div className="rv-chart" style={{ height, position: 'relative', width: '100%' }} role="img" aria-label={label}><Bar role="presentation" data={data} options={options} /></div>;
}
