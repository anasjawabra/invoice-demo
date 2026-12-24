import { cropTargetCells } from './monthlyTargets.js';
import { isCalendarYear, periodValid, samePeriod } from './planMath';
import { eligibleReferencePlans, resolveReferencePlan } from './referenceRules';

// Include saved years outside the usual planning horizon, including partial periods.
export function revenueYears(year, plans = []) {
  const years = new Set();
  for (let y = Math.min(2020, year - 3); y <= year + 5; y++) years.add(y);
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

// The view is a filter carried between screens, never a change to the saved scope.
export function planViewUrl(path, view) {
  if (!view?.amanah || view.amanah === 'all') return path;
  const q = new URLSearchParams({ amanah: view.amanah });
  if (view.muni && view.muni !== 'all') q.set('muni', view.muni);
  return path + (path.includes('?') ? '&' : '?') + q;
}

export const settingsUrl = (year, plan, view) => {
  const q = new URLSearchParams({ year: String(year) });
  if (plan) q.set('plan', plan);
  return planViewUrl('/revenue-settings?' + q, view);
};

// A new period is saved separately. Never scale manual shares to make them look complete.
export function alignPeriod(content, previousPeriod) {
  const period = content.period;
  if (!periodValid(period) || samePeriod(period, previousPeriod)) return content;
  if (content.distribution?.profile === 'amounts') return cropTargetCells(content);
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
