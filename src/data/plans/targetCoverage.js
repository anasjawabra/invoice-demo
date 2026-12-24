import { isCalendarYear, monthRows, periodValid } from './planMath.js';
import { scopeEntityKeys } from './planAccess.js';

// Manual planning inputs belong to the same revision as the targets. Never store
// finance responses here. A scope change invalidates the old combined figures.
export function coverageScope(scope) {
  return scope?.kind === 'ministry' ? 'ministry' : scopeEntityKeys(scope).sort().join('|');
}

export function normalizeCoverage(inputs, scope, period) {
  if (!Array.isArray(inputs) || !inputs.length || !periodValid(period)) return [];
  const keys = new Set(scopeEntityKeys(scope));
  const total = coverageScope(scope);
  const months = monthRows(period);
  const ranges = new Set([period, ...months].map(p => p.start + '/' + p.end));
  const validAmount = n => Number.isSafeInteger(n) && n >= 0;
  const map = new Map();
  for (const input of inputs) {
    if (!input || input.period !== period.start + '/' + period.end) continue;
    const key = input.entityKey;
    if (key === null ? input.scope !== total : !keys.has(key)) continue;
    const row = { entityKey: key, period: input.period, ...(key === null ? { scope: total } : {}) };
    if (validAmount(input.budget) && period.start.slice(0, 4) === period.end.slice(0, 4)) row.budget = input.budget;
    if (Number.isInteger(input.bp) && input.bp > 0 && input.bp <= 20000) row.bp = input.bp;
    const expenses = Object.entries(input.expenses || {}).filter(([range, value]) => ranges.has(range) && validAmount(value));
    if (expenses.length) row.expenses = Object.fromEntries(expenses);
    if (row.budget != null || row.bp || row.expenses) map.set(key, row);
  }
  return Array.from(map.values());
}

export function changeCoverage(content, entityKey, field, value, range) {
  const { target, period, scope } = content;
  const rows = [...(target.coverageInputs || [])];
  const index = rows.findIndex(r => r.entityKey === entityKey);
  const row = { ...rows[index], entityKey, period: period.start + '/' + period.end };
  if (entityKey === null) row.scope = coverageScope(scope);
  if (field === 'expenses') row.expenses = { ...row.expenses, [range]: value };
  else row[field] = value;
  rows[index < 0 ? rows.length : index] = row;
  const next = { ...target, coverageInputs: normalizeCoverage(rows, scope, period) };
  if (!next.coverageInputs.length) delete next.coverageInputs;
  return { ...content, target: next };
}

export function coverageFigures({ content, entityKey, period, finance, exampleBudget, previewBp }) {
  const rows = content.target.coverageInputs || [];
  const row = rows.find(r => r.entityKey === entityKey);
  const range = period.start + '/' + period.end;
  const saved = content.target.basis;
  const inherited = rows.find(r => r.entityKey === null)?.bp;
  const savedRate = saved?.coverage > 0 && saved.coverage <= 2 ? Math.round(saved.coverage * 10000) : null;
  const stored = row?.bp ?? inherited ?? savedRate;
  const bp = previewBp === undefined ? stored : previewBp;
  const available = finance?.status === 'ready' ? finance.metrics : null;
  const budgetMetric = available?.budgetCoverage;
  const expenseMetric = available?.expenseCoverage;
  const budget = budgetMetric?.budget ?? row?.budget ?? (!available ? exampleBudget : null) ?? null;
  const monthly = row?.expenses ? monthRows(content.period).map(m => row.expenses[m.start + '/' + m.end]) : [];
  const sum = monthly.length > 0 && monthly.every(Number.isFinite) ? monthly.reduce((a, b) => a + b, 0) : null;
  const whole = period.start === content.period.start && period.end === content.period.end;
  const expenses = expenseMetric?.expenses ?? row?.expenses?.[range] ?? (whole ? sum : null);
  const required = amount => bp > 0 && Number.isFinite(amount) ? Math.round(amount * bp / 10000) : null;
  const annual = isCalendarYear(content.period);
  const budgetTarget = required(budget);
  const expenseTarget = required(expenses);
  const expensePeriod = expenseMetric?.denominatorPeriod;
  const exact = !expensePeriod || (expensePeriod.from === period.start && expensePeriod.to === period.end);
  const applicable = annual ? budgetTarget : whole && exact ? expenseTarget : null;
  return { budget, expenses, bp, range, annual, budgetTarget, expenseTarget, applicable,
    rateSource: row?.bp ? 'manual' : inherited ? 'plan' : savedRate ? 'basis' : null,
    budgetSource: budgetMetric ? 'finance' : row?.budget != null ? 'manual' : budget != null ? 'demo' : null,
    expenseSource: expenseMetric ? 'finance' : row?.expenses?.[range] != null ? 'manual' : expenses != null ? 'sum' : null,
    budgetRate: budgetMetric?.valuePercent, expenseRate: expenseMetric?.valuePercent };
}
