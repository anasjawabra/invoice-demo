import React, { useState } from 'react';
import Select from '../../ui/Select';
import { Field, Notice } from './editorBits';
import { MASKED_TARGET_LABEL } from '../../../data/plans/planRules';
import { monthRows } from '../../../data/plans/planMath';
import { scopeEntityKeys } from '../../../data/plans/planAccess';
import { monthLabel } from './TabMonthly';
import TargetCoverage from './TargetCoverage';
import './targetWorkspace.css';

export default function TabTarget({ ctx, scopePicker }) {
  const { lang, content, viewScope } = ctx;
  const L = (ar, en) => lang === 'ar' ? ar : en;
  const [month, setMonth] = useState('');
  const keys = scopeEntityKeys(content.scope);
  const entityKey = keys.includes(viewScope?.amanah) ? viewScope.amanah : null;
  const rows = monthRows(content.period);
  const selected = rows.find(r => r.ym === month);
  if (content.target?.masked) return <Notice kind="info">{MASKED_TARGET_LABEL[lang]}</Notice>;
  return (
    <div className="tc-workspace">
      <div className="tc-controls">
        {scopePicker}
        <Field label={L('فترة المنصرف', 'Expenditure period')} htmlFor="pe-view-month">
          <Select id="pe-view-month" className="select" value={selected?.ym || ''} onChange={e => setMonth(e.target.value)}>
            <option value="">{L('كامل الفترة', 'Full period')}</option>
            {rows.map(r => <option key={r.ym} value={r.ym}>{monthLabel(r.ym, lang)}</option>)}
          </Select>
        </Field>
        <small>{L('المبالغ بمليون ريال', 'Amounts in SAR millions')}</small>
      </div>
      {rows.length > 0 && keys.length > 0 && <TargetCoverage key={[entityKey, content.period.start, content.period.end, selected?.ym].join(':')}
        ctx={ctx} entityKey={entityKey} period={selected || content.period} />}
    </div>
  );
}
