// Presentation model for the second dashboard. Invoice figures remain owned by
// the shared snapshot; the outlook reuses the platform's three-month baseline.
import { EXCLUSION_RULES, CATEGORY_LABELS, monthsBetween } from './revenueMetrics';
import { REVENUE_SOURCES, DATA_START } from './revenueLedger';
import { baselineRate, FORECAST_METHOD_LABEL } from './planForecast';
import { historyMonths } from './plans/planBasis';
import { monthEnd } from './plans/planMath';
import { addDaysIso } from './clock';

const bi = (ar, en) => ({ ar, en });
export const ratioValue = (a, b) => Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b : null;
export const DASHBOARD2_COLORS = Array.from({ length: 8 }, (_, i) => `var(--d2-category-${i + 1})`);
export const DASHBOARD2_MAP_METRICS = { rate: { kind: 'ratio' }, collected: { kind: 'amount' }, uncollected: { kind: 'amount' } };
export const millionNumber = value => Number.isFinite(value) ? (value / 1e6).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—';
export const formatDashboardAmount = (value, lang = 'ar') => Number.isFinite(value) ? `${millionNumber(value)} ${lang === 'ar' ? 'مليون ريال' : 'M SAR'}` : '—';
export const dashboardChartX = (index, count, rtl = false, left = 60, right = 802) => left + (right - left) * ((rtl ? count - 1 - index : index) + .5) / Math.max(1, count);
export function dashboardMapEncoding(metric, value, max, radius = 35) {
  if (!DASHBOARD2_MAP_METRICS[metric]) throw new Error(`Unknown map metric: ${metric}`);
  if (!Number.isFinite(value)) return { fill: 'url(#d2-map-unavailable)', radius: 0, negative: false, available: false };
  const negative = value < 0;
  if (DASHBOARD2_MAP_METRICS[metric].kind === 'amount') {
    return { fill: 'var(--d2-map-neutral)', radius: max > 0 ? Math.sqrt(Math.abs(value) / max) * radius : 0, negative, available: true };
  }
  return { fill: negative ? 'url(#d2-map-negative)' : `var(--d2-seq-${Math.min(4, Math.floor(Math.max(0, value) * 5)) + 1})`, radius: 0, negative, available: true };
}

export function dashboard2Model(snapshot, previous, comparison) {
  const totals = snapshot.totals;
  const sources = (snapshot.bySource || []).map(s => ({ ...s, label: REVENUE_SOURCES[s.key] || bi(s.key, s.key) })).sort((a,b) => b.net - a.net);
  const exclusions = Object.entries(snapshot.exclusionsByCategory || {}).map(([key, row]) => {
    const rule = EXCLUSION_RULES.find(r => r.category === key);
    return { ...row, key, label: rule?.label || rule?.name || (key === 'cancelled' ? bi('ملغاة في المصدر', 'Cancelled in the source') : bi(key, key)) };
  });
  // Rule categories omit source cancellations; the headline exclusion total
  // includes them. Keep their separate service-owned amount in the breakdown.
  if (totals.cancelled > 0 && !exclusions.some(r => r.key === 'cancelled')) {
    exclusions.push({ key: 'cancelled', amount: totals.cancelled, count: totals.cancelledCount, label: bi('ملغاة في المصدر', 'Cancelled in the source') });
  }
  exclusions.sort((a,b) => b.amount - a.amount);
  const statuses = (snapshot.byStatus || []).map(row => ({ ...row, label: row.key === 'collected' ? bi('محصلة بالكامل', 'Fully collected') : CATEGORY_LABELS[row.key] || bi(row.key,row.key) }));
  const oldMonths = new Map((previous?.byMonth || []).map(r => [r.month, r]));
  const comparable = !!comparison?.comparable;
  const months = monthsBetween(snapshot.scope.from, snapshot.scope.to < snapshot.cutoff ? snapshot.scope.to : snapshot.cutoff);
  const monthly = new Map((snapshot.byMonth || []).map(r => [r.month, r]));
  const priorMonths = previous ? monthsBetween(previous.scope.from, previous.scope.to < previous.cutoff ? previous.scope.to : previous.cutoff) : [];
  const timeline = months.map((month, index) => {
    const row = monthly.get(month);
    const priorMonth = priorMonths[index];
    const priorCovered = comparable && priorMonth && priorMonth >= DATA_START.slice(0,7);
    // The service covers the selected months; a covered month without invoices is zero.
    const covered = month >= DATA_START.slice(0,7);
    return { month, gross: covered ? row?.gross || 0 : null, net: covered ? row?.net || 0 : null, collected: covered ? row?.collected || 0 : null,
      previous: priorCovered ? oldMonths.get(priorMonth)?.collected ?? 0 : null };
  });
  return { totals, sources, exclusions, statuses, timeline, comparable,
    beforeRate: totals.collectedOverGross?.calculable ? totals.collectedOverGross.value : null,
    rate: totals.collectedOverNet?.calculable ? totals.collectedOverNet.value : null,
    exclusionRate: ratioValue(totals.exclusions, totals.gross),
    overdueRate: ratioValue(totals.overdueOutstanding, totals.outstanding),
    change: comparable && comparison.collectedChange?.calculable ? comparison.collectedChange.value : null,
    rateChange: comparable && comparison.collectedOverNetPp?.calculable ? comparison.collectedOverNetPp.value : null,
  };
}

export function timelineMode(rows, cumulative = false) {
  if (!cumulative) return rows;
  const sums = { net: 0, collected: 0, previous: 0 };
  const missing = {};
  return rows.map(row => {
    const next = { ...row };
    for (const key of Object.keys(sums)) {
      if (row[key] == null) missing[key] = true;
      else sums[key] += row[key];
      next[key] = missing[key] ? null : sums[key];
    }
    return next;
  });
}

// Calendar-day fractions, exactly as the shared run-rate method; no probabilities
// or invoice recovery claims are inferred from receipts.
export function forecastMonths(from, through, monthlyRate) {
  if (!Number.isFinite(monthlyRate)) return null;
  let total = 0;
  for (const ym of monthsBetween(from, through)) {
    const start = from > `${ym}-01` ? from : `${ym}-01`;
    const end = through < monthEnd(ym) ? through : monthEnd(ym);
    const days = (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000 + 1;
    if (days > 0) total += monthlyRate * days / Number(monthEnd(ym).slice(8));
  }
  return total;
}

export function buildDashboardOutlook(series, cutoff) {
  const values = new Map((series?.months || []).map((m,i) => [m,series.values[i]]));
  const window = historyMonths(cutoff).map(month => ({ month, value: month >= DATA_START.slice(0,7) ? values.get(month) ?? null : null }));
  const ready = window.length === 3 && window.every(r => Number.isFinite(r.value) && r.value >= 0);
  const monthlyRate = ready ? baselineRate(window.map(r=>r.value)) : null;
  const next = addDaysIso(cutoff, 1), through = addDaysIso(cutoff, 90), year = cutoff.slice(0,4);
  const annual = `${year}-12-31`;
  const yearValues = (series?.months || []).filter(m=>m.startsWith(year)).map(m=>values.get(m));
  const actual = yearValues.length === Number(cutoff.slice(5,7)) && yearValues.every(Number.isFinite) ? yearValues.reduce((a,b)=>a+b,0) : null;
  const remaining = forecastMonths(next, annual, monthlyRate);
  return { ready, cutoff, through, window, monthlyRate, expected90: forecastMonths(next,through,monthlyRate), actual,
    expectedYear: ready && actual != null && remaining != null ? actual + remaining : null,
    remaining, method: FORECAST_METHOD_LABEL, year };
}

export async function loadDashboardOutlook(rev) {
  const cutoff = rev.scopeEff.to < rev.cfg.cutoff ? rev.scopeEff.to : rev.cfg.cutoff;
  const historyStart = `${historyMonths(cutoff)[0]}-01`;
  const yearStart = `${cutoff.slice(0,4)}-01-01`;
  let from = historyStart < yearStart ? historyStart : yearStart;
  if (from < DATA_START) from = DATA_START;
  const series = await rev.data.series({ ...rev.scopeEff, from, to: cutoff }, { asOf: cutoff });
  return buildDashboardOutlook(series, cutoff);
}
