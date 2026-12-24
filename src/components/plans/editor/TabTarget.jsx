import React, { useEffect, useRef, useState } from 'react';
import Select from '../../ui/Select';
import { AmountInput, Field, Notice } from './editorBits';
import { clearTargetBasis, entityName, milText, setEntityAmount, setTargetAmount } from './editorLogic';
import { allocationSummary, distributionSummary, MASKED_TARGET_LABEL } from '../../../data/plans/planRules';
import { isCalendarYear, monthRows } from '../../../data/plans/planMath';
import { scopeEntityKeys } from '../../../data/plans/planAccess';
import { fmtRiyadh } from '../../../data/clock';
import TabAllocation from './TabAllocation';
import TabMonthly, { monthLabel } from './TabMonthly';
import TargetCoverage from './TargetCoverage';
import './targetWorkspace.css';

// Display the sum of entity schedules, including their own overrides and rounding.
function selectedTarget(content, entityKey, month) {
  const keys = entityKey ? [entityKey] : content.allocations.map(a => a.entityKey);
  if (!keys.length) keys.push(null);
  const amounts = keys.map(k => {
    const split = distributionSummary(content, { entityKey: k });
    return split.complete ? split.months.find(r => r.ym === month)?.amount : null;
  });
  return amounts.every(Number.isFinite) ? amounts.reduce((a, b) => a + b, 0) : null;
}

export default function TabTarget({ ctx, scopePicker, jump }) {
  const { tx, lang, content, update, canEdit, reason, viewScope } = ctx;
  const L = (ar, en) => lang === 'ar' ? ar : en;
  const [month, setMonth] = useState('');
  const monthly = useRef(null);
  const allocation = useRef(null);
  const keys = scopeEntityKeys(content.scope);
  const entityKey = keys.includes(viewScope?.amanah) ? viewScope.amanah : null;
  const year = content.period.start?.slice(0, 4);
  const rows = monthRows(content.period);
  const selected = rows.find(r => r.ym === month);
  const period = selected || content.period;
  const masked = !!content.target?.masked;
  const dis = !canEdit || masked;
  const sum = allocationSummary(content);
  const basis = content.target?.basis;
  const item = content.allocations.find(a => a.entityKey === entityKey);
  const target = entityKey ? item?.amount : content.target?.amount;
  const monthlyAmount = selected && target != null ? selectedTarget(content, entityKey, selected.ym) : null;
  const scopeName = entityKey ? entityName(entityKey, lang) : L('الخطة', 'Plan');
  const annual = isCalendarYear(content.period);
  const label = annual ? L('المستهدف السنوي', 'Annual target') : L('مستهدف فترة الخطة', 'Plan period target');
  const setTarget = value => update(c => entityKey ? setEntityAmount(c, entityKey, value) : setTargetAmount(c, value));
  useEffect(() => {
    if (!jump) return;
    const dest = jump.tab === 'monthly' ? monthly.current : allocation.current;
    if (!dest) return;
    if (jump.tab === 'monthly') dest.open = true;
    dest.scrollIntoView?.({ block: 'nearest' });
  }, [jump]);
  return (
    <div className="tc-workspace">
      <div className="tc-controls">
        {scopePicker}
        <Field label={L('عرض الفترة', 'Display period')} htmlFor="pe-view-month">
          <Select id="pe-view-month" className="select" value={selected?.ym || ''} onChange={e => setMonth(e.target.value)}>
            <option value="">{annual ? L('كامل السنة', 'Full year') + ' ' + year : L('كامل الفترة', 'Full period')}</option>
            {rows.map(r => <option key={r.ym} value={r.ym}>{monthLabel(r.ym, lang)}</option>)}
          </Select>
        </Field>
        <small>{L('جميع المبالغ بمليون ريال', 'All amounts in SAR millions')}</small>
      </div>
      {masked && <Notice kind="info" title={(content.target?.label || MASKED_TARGET_LABEL)[lang]}>{tx('target.maskedNote')}</Notice>}
      {!masked && rows.length > 0 && keys.length > 0 && <TargetCoverage key={[entityKey, content.period.start, content.period.end, selected?.ym].join(':')}
        ctx={ctx} entityKey={entityKey} period={period} />}
      <div className={'tc-plan' + (selected ? ' tc-plan--monthly' : '')}>
        <Field htmlFor="pe-target" label={label + ' · ' + scopeName}>
          <AmountInput key={entityKey || "plan"} id="pe-target" value={target ?? null} disabled={dis} disabledReason={reason} label={label} onCommit={setTarget} />
        </Field>
        {selected && <div className="tc-total tc-month-target">
          <span>{L('مستهدف', 'Target for')} {monthLabel(selected.ym, lang)}</span>
          <strong dir="ltr">{milText(monthlyAmount) || '—'}</strong>
        </div>}
        {!masked && <div className="tc-total">
          <span>{L('مجموع مستهدفات الجهات', 'Entity targets total')}</span>
          <strong dir="ltr">{milText(sum.allocated)}</strong>
          {sum.allocated > 0 && sum.target !== sum.allocated && <button type="button" className="pe-linkbtn" disabled={dis}
            onClick={() => update(c => setTargetAmount(c, allocationSummary(c).allocated))}>{L('استخدام المجموع كمستهدف للخطة', 'Use total as plan target')}</button>}
        </div>}
        {!masked && <div className="tc-total"><span>{L('المتبقي للتخصيص', 'Left to allocate')}</span>
          <strong dir="ltr">{sum.hasTarget ? milText(sum.target - sum.allocated) : '—'}</strong>
          {sum.excess > 0 && <small>{L('تجاوز التخصيص المستهدف', 'Over target')}</small>}
        </div>}
        <details className="tc-help">
          <summary>{L('تفاصيل الحساب', 'Calculation notes')}</summary>
          <p>{tx('target.unitRounding')}</p><p>{tx('target.noRowEdit')}</p>
        {basis && !entityKey && (
          <div className="pe-basis" role="status">
            <b>{tx('aid.basisTitle')}</b>
            <span> {tx('aid.basisText', { budget: milText(basis.budget), cov: (basis.coverage * 100).toFixed(1).replace(/\.0$/, ''), at: basis.at ? fmtRiyadh(basis.at, { time: false }) : '—' })}</span>
            {content.target.amount !== Math.round(basis.budget * basis.coverage) && <span className="pe-basis__diff"> {tx('aid.basisDiffers')}</span>}
            {basis.carriedFromYear && <span className="pe-basis__carried" id="pe-basis-carried"> {tx('aid.basisCarried', { year: year ?? '', from: basis.carriedFromYear, cov: (basis.coverage * 100).toFixed(1).replace(/\.0$/, '') })}</span>}
            <button type="button" className="pe-linkbtn" disabled={dis} onClick={() => update((c) => clearTargetBasis(c))}>{tx('aid.clearBasis')}</button>
          </div>
        )}
        </details>
      </div>
      {(!entityKey || item) && <details ref={monthly} className="tc-profile" key={entityKey || 'plan'}>
        <summary>{entityKey ? L('التوزيع الشهري للجهة', 'Monthly split for entity') : L('التوزيع الشهري الافتراضي للجهات', 'Default monthly split for entities')}
          <span>{scopeName}</span></summary>
        <TabMonthly ctx={ctx} fixedEntity={entityKey} />
      </details>}
      <div ref={allocation}><TabAllocation ctx={ctx} month={selected?.ym} /></div>
    </div>
  );
}
