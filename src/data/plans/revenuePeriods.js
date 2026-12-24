import { isCalendarYear, periodValid, samePeriod } from './planMath';
import { eligibleReferencePlans, resolveReferencePlan } from './referenceRules';

// Include saved years outside the usual planning horizon, including partial periods.
export function revenueYears(year, plans = []) {
  const years = new Set();
  for (let y = year - 3; y <= year + 5; y++) years.add(y);
  for (const { content } of plans) {
    const period = content?.period;
    if (!periodValid(period)) continue;
    for (let y = Number(period.start.slice(0, 4)); y <= Number(period.end.slice(0, 4)); y++) years.add(y);
  }
  return [...years].filter(y => y >= 1990 && y <= 2200).sort((a, b) => a - b);
}

// Never silently select a different record for a stale link or an ambiguous year.
export function settingsSelection({ plans, references }, year, id) {
  const options = eligibleReferencePlans(year, plans);
  const reference = resolveReferencePlan({ year, plans, references });
  const plan = id ? options.find(p => p.id === id) : reference.plan;
  return { options, reference, plan, creating: id === 'new' || (!id && !options.length && reference.state === 'none') };
}

export const settingsUrl = (year, plan) => {
  const q = new URLSearchParams({ year: String(year) });
  if (plan) q.set('plan', plan);
  return '/revenue-settings?' + q;
};

// A new period is saved separately. Never scale manual shares to make them look complete.
export function alignPeriod(content, previousPeriod) {
  const period = content.period;
  if (!periodValid(period) || samePeriod(period, previousPeriod)) return content;
  const within = d => {
    if (d?.profile !== 'manual') return d;
    const weights = Object.entries(d.weights || {}).filter(([ym]) => ym >= period.start.slice(0, 7) && ym <= period.end.slice(0, 7));
    return { ...d, weights: Object.fromEntries(weights) };
  };
  const result = { ...content, distribution: within(content.distribution) };
  if (content.entityDistributions) {
    result.entityDistributions = Object.fromEntries(Object.entries(content.entityDistributions).map(([key, d]) => [key, within(d)]));
  }
  return result;
}

// The existing dashboard's annual comparisons require a full calendar year.
export function annualReferenceYear(period) {
  return isCalendarYear(period) ? Number(period.start.slice(0, 4)) : null;
}
