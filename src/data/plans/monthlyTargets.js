import { monthRows, planMonthly } from './planMath.js';
import { scopeEntityKeys } from './planAccess.js';
import { changeCoverage } from './targetCoverage.js';
import { ENTITIES } from '../catalog.js';

// The revenue workbook calls the central, non-Amanah revenue bucket the Diwan.
const names = new Map(ENTITIES.map(e => [e.en, e]));
// FBC's 001 and the internal ministry units share one collection target.
export const MINISTRY_TARGET_KEY = 'Housing Sector';
export function targetEntityName(key, lang = 'ar') {
  if (key === MINISTRY_TARGET_KEY) return lang === 'ar' ? 'الوزارة (الديوان والإسكان)' : 'Ministry (Diwan and Housing)';
  return names.get(key)?.[lang] || String(key ?? '');
}
export const targetEntityLabel = key => ({ ar: targetEntityName(key), en: targetEntityName(key, 'en') });
export const orderedKeys = scope => scopeEntityKeys(scope).sort((a, b) => Number(b === MINISTRY_TARGET_KEY) - Number(a === MINISTRY_TARGET_KEY));
export const sumH = values => values.reduce((a, v) => a + (v ?? 0), 0);
export const showH = n => n == null ? '—' : (n / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const inputH = n => n == null ? '' : String(n / 100);

// Parse decimal digits before rounding so that values ending in .005 round
// exactly like the finance import. Only Excel inputs may have sub-halalas.
export function parseTarget(value, fromWorkbook = false) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' && typeof value !== 'number') return NaN;
  const s = String(value).trim().replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776)).replace(/٫/g, '.').replace(/٬/g, ',');
  if (!s) return null;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?(?:[eE][+-]?\d+)?$/.test(s)) return NaN;
  const [mantissa, exp] = s.replace(/,/g, '').toLowerCase().split('e');
  const [int, frac = ''] = mantissa.split('.');
  if (!fromWorkbook && (frac.length > 2 || exp != null)) return NaN;
  const offset = int.length + Number(exp || 0) + 2;
  if (offset > 40 || mantissa.length > 80) return NaN;
  if (offset < 0) return 0;
  const digits = (int + frac).padEnd(offset + 1, '0');
  const h = Number(digits.slice(0, offset)) + (digits[offset] >= '5' ? 1 : 0);
  return Number.isSafeInteger(h) ? h : NaN;
}

// Existing plans retain their saved schedules until the first direct edit.
// A missing cell is distinct from an explicit zero.
export function targetCells(content) {
  const result = {};
  const schedule = planMonthly(content, content.period);
  for (const { entityKey } of content.allocations || []) {
    const d = content.entityDistributions?.[entityKey] || content.distribution;
    if (d?.profile === 'amounts') result[entityKey] = { ...d.halalas };
    else if (d?.profile) result[entityKey] = Object.fromEntries(schedule.rows.map(({ ym }, i) =>
      [ym, Math.round(schedule.entities[entityKey][i] * 100)]));
  }
  return result;
}

export function setTargetCells(content, changes, upload = null) {
  const months = monthRows(content.period).map(r => r.ym);
  const allowed = new Set(scopeEntityKeys(content.scope));
  const cells = targetCells(content);
  const previous = new Map(content.allocations.map(a => [a.entityKey, a]));
  const changed = new Set();
  for (const { key, ym, value } of changes) {
    if (!allowed.has(key) || !months.includes(ym) || (value !== null && (!Number.isSafeInteger(value) || value < 0))) throw new Error('invalid_target_cell');
    const row = cells[key] ||= {};
    if (value == null) delete row[ym];
    else row[ym] = value;
    changed.add(key);
  }
  const allocations = [], entityDistributions = {};
  let total = 0;
  for (const [entityKey, row] of Object.entries(cells)) {
    if (!Object.keys(row).length) continue;
    const amountH = sumH(Object.values(row));
    total += amountH;
    if (!Number.isSafeInteger(total)) throw new Error('target_overflow');
    const old = previous.get(entityKey);
    allocations.push({ ...old, entityKey, amount: amountH / 100, origin: changed.has(entityKey) ? 'manual' : old.origin });
    entityDistributions[entityKey] = { profile: 'amounts', halalas: row };
  }
  // A legacy suggestion can supply a saved coverage rate, never a monthly amount.
  const rate = content.target.basis?.coverage;
  const keepRate = rate > 0 && rate <= 2 && !content.target.coverageInputs?.some(r => r.entityKey === null && r.bp);
  const prior = keepRate ? changeCoverage(content, null, 'bp', Math.round(rate * 10000)).target : content.target;
  const target = { ...prior, amount: allocations.length ? total / 100 : null };
  delete target.basis;
  if (upload) target.upload = upload;
  return { ...content, allocations, entityDistributions, distribution: { profile: 'amounts' }, target };
}

export function cropTargetCells(content) {
  if (content.distribution?.profile !== 'amounts') return content;
  const months = new Set(monthRows(content.period).map(r => r.ym));
  const entityDistributions = {};
  for (const [key, d] of Object.entries(content.entityDistributions || {})) {
    entityDistributions[key] = { profile: 'amounts', halalas: Object.fromEntries(Object.entries(d.halalas || {}).filter(([ym]) => months.has(ym))) };
  }
  const next = setTargetCells({ ...content, entityDistributions }, []);
  delete next.target.upload;
  return next;
}
