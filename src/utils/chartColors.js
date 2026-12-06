// Shared DGA colour semantics. Roles describe the measure, never its translated
// title, rank, amount or position in a series. Saved figures are not modified.
export const CHART_COLORS = Object.freeze({
  neutral: '#6C737F', gross: '#9DA4AE', net: '#6C737F', total: '#6C737F',
  collected: '#1B8354', actual: '#1B8354', cash: '#54C08A', received: '#54C08A', collectedPrevious: '#54C08A',
  uncollected: '#F79009', actionable: '#DC6803', overdue: '#D92D20',
  exclusions: '#9DA4AE', excluded: '#9DA4AE',
  planned: '#1570EF', forecast: '#84CAFF', target: '#9DA4AE',
  notDue: '#6C737F', dueUnknown: '#D2D6DB', unknown: '#D2D6DB',
  increase: '#1B8354', decrease: '#D92D20', deviation: '#6C737F'
});
export const CATEGORY_COLORS = Object.freeze(['#166A45', '#1570EF', '#DC6803', '#6C737F', '#54C08A', '#84CAFF']);
export const CHART_RAMPS = Object.freeze({
  neutral: ['#F3F4F6', '#9DA4AE', '#384250'],
  collected: ['#F3FCF6', '#54C08A', '#14573A'],
  uncollected: ['#FFFAEB', '#FEC84B', '#93370D'],
  overdue: ['#FEF3F2', '#FDA29B', '#912018']
});
export const roleColor = (role) => CHART_COLORS[role] || CHART_COLORS.neutral;
export function seriesColor(series, index = 0, pointIndex = null) {
  const role = pointIndex != null && series?.pointRoles?.[pointIndex] || series?.role;
  if (role === 'deviation' && pointIndex != null) {
    const v = series.values?.[pointIndex];
    return v > 0 ? CHART_COLORS.increase : v < 0 ? CHART_COLORS.decrease : CHART_COLORS.neutral;
  }
  return CHART_COLORS[role] || (series?.categorical ? CATEGORY_COLORS[index % CATEGORY_COLORS.length] : CHART_COLORS.neutral);
}
const aliases = { outstanding: 'uncollected', unpaid: 'uncollected', amountExcluded: 'exclusions', rate: 'collected', collectionRate: 'collected', count: 'neutral', amount: 'neutral', plannedToDate: 'planned', planned_to_date: 'planned' };
export function chartSeriesRole(block, series, index) {
  if (block?.id === 'plan:deviation') return 'deviation';
  if (block?.id === 'plan:sources') return 'actionable';
  if (block?.id === 'plan:cumulative') return ({ actual: 'collected', planned: 'planned', planned_to_date: 'planned', target: 'target', forecast: 'forecast' })[series?.kind] || 'neutral';
  if (series?.role && CHART_COLORS[series.role]) return series.role;
  const measures = block?.dim?.measures || [];
  const key = (measures[index] || (measures.length === 1 ? measures[0] : null))?.key;
  return CHART_COLORS[key] ? key : aliases[key] || block?.colorRole || 'neutral';
}
export function withChartSemantics(block) {
  if (!block) return block;
  return { ...block, series: (block.series || []).map((s, i) => { const role = chartSeriesRole(block, s, i); const categorical = role === 'neutral' && block.series.length > 1; return { ...s, role: categorical ? null : role, categorical }; }) };
}
