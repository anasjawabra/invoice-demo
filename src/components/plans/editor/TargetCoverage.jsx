import React, { useState } from 'react';
import { post } from '../../../api/client';
import { useAccess } from '../../../context/AuthContext';
import { useAsync } from '../../../utils/useAsync';
import { riyadhToday } from '../../../data/clock';
import { geoScopeKey } from '../../../data/geoScope';
import { canMutateScope, scopeEntityKeys } from '../../../data/plans/planAccess';
import { changeCoverage, coverageFigures } from '../../../data/plans/targetCoverage';
import { appropriationOf, appropriationTotal } from '../../../data/appropriations';
import { AmountInput, Field } from './editorBits';
import { applyBudgetAid, bpText, clearTargetBasis, milText, parsePctToBp, riyalText, setEntityAmount, setTargetAmount } from './editorLogic';

function useFinance(scope, period, masked) {
  const access = useAccess();
  const geo = access.effectiveScope('dashboard');
  const today = riyadhToday();
  const from = period.start;
  const to = period.end > today ? today : period.end;
  const enabled = !masked && access.can('dashboard') && canMutateScope(geo, scope)
    && from <= to && from.slice(0, 4) === to.slice(0, 4);
  const keys = scopeEntityKeys(scope);
  const amanah = scope.kind === 'ministry' ? 'all' : keys.length === 1 ? keys[0] : keys;
  const request = { from, to, amanah, muni: 'all', source: 'all' };
  const key = JSON.stringify([request, geoScopeKey(geo), enabled]);
  const [retry, setRetry] = useState(0);
  const state = useAsync(async signal => ({
    key, result: enabled ? await post('/finance/performance', { scope: request }, { signal, cached: false }) : null
  }), [key, retry]);
  return { loading: enabled && state.loading, retry: enabled ? () => setRetry(n => n + 1) : null,
    result: enabled && !state.loading && !state.error && state.data?.key === key ? state.data.result : null };
}

export default function TargetCoverage({ ctx, entityKey, period }) {
  const { content, update, canEdit, lang } = ctx;
  const L = (ar, en) => lang === 'ar' ? ar : en;
  const scope = entityKey ? { kind: 'entities', entityKeys: [entityKey] } : content.scope;
  const source = useFinance(scope, period, content.target?.masked);
  const year = Number(period.start.slice(0, 4));
  const wholeYear = content.period.start.slice(0, 4) === content.period.end.slice(0, 4);
  const keys = scopeEntityKeys(scope);
  const exampleBudget = !wholeYear || !keys.length || source.result?.status !== 'not_configured' ? null : scope.kind === 'ministry'
    ? appropriationTotal(undefined, year)?.expAdjusted
    : keys.every(k => appropriationOf(k, year)) ? appropriationTotal(keys, year)?.expAdjusted : null;
  const [text, setText] = useState(null);
  const parsed = text == null ? null : parsePctToBp(text);
  const invalid = parsed && (parsed.invalid || (!parsed.empty && !(parsed.bp > 0 && parsed.bp <= 20000)));
  const inputs = { period, entityKey, finance: source.result, exampleBudget };
  const figures = coverageFigures({ ...inputs, content, previewBp: invalid ? null : parsed?.bp });
  const { budget, expenses, budgetSource, expenseSource, range, bp, annual, applicable: amount } = figures;
  const actualRange = source.result?.metrics?.expenseCoverage?.denominatorPeriod;

  // Only an explicit edit changes the working target. Loading, changing view or
  // refreshing the finance service can never overwrite a manual amount.
  const apply = c => {
    const next = coverageFigures({ ...inputs, content: c });
    const value = next.applicable;
    if (!Number.isSafeInteger(value) || value <= 0) return c;
    if (entityKey) return setEntityAmount(c, entityKey, value);
    if (!next.annual || next.budgetSource === 'finance') return clearTargetBasis(setTargetAmount(c, value));
    return applyBudgetAid(c, { suggestion: value, basis: { method: 'budget_x_coverage', budget: next.budget, coverage: next.bp / 10000 } });
  };
  const patch = (field, value) => update(c => {
    const next = changeCoverage(c, entityKey, field, value, range);
    if (value == null || source.loading) return next;
    return field === 'bp' || field === (annual ? 'budget' : 'expenses') ? apply(next) : next;
  });
  const commit = () => {
    if (!parsed || invalid) return;
    patch('bp', parsed.bp || null);
    setText(null);
  };
  const sourceText = kind => ({
    finance: L('المالية', 'Finance'), manual: L('إدخال يدوي', 'Manual'), demo: L('بيانات تجريبية', 'Demo data'),
    sum: L('مجموع الأشهر', 'Sum of months')
  }[kind] || L('غير متاح · أدخل القيمة', 'Unavailable · enter amount'));
  const money = (value, id) => <output id={id} dir="ltr" title={riyalText(value, lang)}>{value == null ? '—' : milText(value)}</output>;
  const budgetLabel = L('الميزانية المعدلة للسنة', 'Adjusted annual budget');
  const expenseLabel = L('المنصرف الفعلي للفترة', 'Period expenditure');
  const field = (id, label, kind, value, name) => <Field htmlFor={id} label={label}>
    {kind === 'finance' || kind === 'sum' ? money(value, id)
      : <AmountInput compact id={id} disabled={!canEdit || source.loading} label={label} value={value}
          onCommit={n => patch(name, n)} />}
    <small>{sourceText(kind)}{name === 'expenses' && actualRange && <> · <bdi dir="ltr">{actualRange.from} – {actualRange.to}</bdi></>}</small>
  </Field>;
  return (
    <section className="tc-coverage" aria-labelledby="tc-title">
      <div className="tc-line">
        <h3 id="tc-title">{L('تغطية الأبواب الثلاثة الأولى', 'Coverage of chapters 1–3')}</h3>
        <small role="status">{source.loading ? L('جار تحديث المالية…', 'Refreshing finance…')
          : source.result?.status === 'ready' ? L('مصدر البيانات · المالية', 'Data source · Finance')
            : L('القيم اليدوية للتخطيط فقط', 'Manual figures are for planning only')}
          {source.retry && <button type="button" className="pe-linkbtn" disabled={source.loading} onClick={source.retry}>{L('تحديث', 'Refresh')}</button>}
        </small>
      </div>
      <div className="tc-grid">
        {wholeYear && field('pe-aid-budget', budgetLabel, budgetSource, budget, 'budget')}
        {field('pe-expenses', expenseLabel, expenseSource, expenses, 'expenses')}
        <Field label={L('نسبة التغطية المطلوبة', 'Required coverage')} htmlFor="pe-aid-cov">
          <span className="pe-pct"><input id="pe-aid-cov" className="input pe-pct__in" inputMode="decimal" dir="ltr" disabled={!canEdit || source.loading}
            value={text ?? (bp ? bpText(bp) : '')} placeholder="—" aria-invalid={!!invalid}
            onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />%</span>
          {!invalid && figures.rateSource && <small>{figures.rateSource === 'manual' ? sourceText('manual') : L('من إعدادات الخطة', 'From plan settings')}</small>}
          {invalid && <small className="pe-field__err" role="alert">{L('اكتب نسبة أكبر من صفر وحتى 200٪', 'Enter more than 0 and up to 200%')}</small>}
        </Field>
        {wholeYear && <div><span>{L('الميزانية المعدلة × النسبة', 'Annual budget × rate')}</span>{money(figures.budgetTarget, 'pe-aid-sug')}
          {figures.budgetRate != null && <small>{L('التغطية الفعلية', 'Actual coverage')} <bdi>{figures.budgetRate.toFixed(1)}%</bdi></small>}</div>}
        <div><span>{L('المطلوب لتغطية المنصرف', 'Expenditure × rate')}</span>{money(figures.expenseTarget, 'pe-expense-required')}
          {figures.expenseRate != null && <small>{L('التغطية الفعلية', 'Actual coverage')} <bdi>{figures.expenseRate.toFixed(1)}%</bdi></small>}</div>
      </div>
      <div className="tc-line">
        <p>{annual ? L('يتغير مستهدف السنة بتعديل الميزانية أو النسبة. المنصرف يخص الفترة المعروضة.', 'Editing the adjusted budget or rate updates the annual target. Spending covers the displayed period.')
          : L('للفترة المخصصة، اختر كامل الفترة لاستخدام المنصرف × نسبة التغطية.', 'For a custom range, select the complete period to use expenditure × coverage.')}</p>
        <button type="button" className="btn btn-sm" id="pe-apply-cover" disabled={!canEdit || source.loading || !Number.isSafeInteger(amount) || amount <= 0} onClick={() => update(apply)}>
          {entityKey ? L('تطبيق على الجهة', 'Apply to entity') : L('استخدم هذا المبلغ للخطة', 'Use this amount for the plan')}
        </button>
      </div>
    </section>
  );
}
