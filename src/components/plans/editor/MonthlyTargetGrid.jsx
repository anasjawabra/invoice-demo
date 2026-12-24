import React, { useMemo, useState } from 'react';
import { monthRows } from '../../../data/plans/planMath';
import { inputH, orderedKeys, parseTarget, setTargetCells, showH, sumH, targetCells, targetEntityName } from '../../../data/plans/monthlyTargets';
import { allocationTableModel } from './editorLogic';
import TabAllocation, { ReferenceDifference } from './TabAllocation';
import { monthLabel } from './TabMonthly';
import './monthlyTargetGrid.css';

export function TargetTable({ keys, months, cells, lang, onEdit, base }) {
  const [issue, setIssue] = useState('');
  const L = (ar, en) => lang === 'ar' ? ar : en;
  const labels = months.map(ym => monthLabel(ym, lang).replace(/\s+[0-9]{4}$/, ''));
  const total = amounts => amounts.some(n => n != null) ? showH(sumH(amounts)) : '—';
  const entries = key => months.map(ym => cells[key]?.[ym]);
  const apply = list => {
    try { onEdit(list); setIssue(''); }
    catch { setIssue(L('راجع مبالغ الخلايا ونطاق الخطة.', 'Check the amounts and the plan scope.')); }
  };
  const paste = (event, r, c) => {
    const text = event.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!/[\t\n]/.test(text)) return;
    event.preventDefault();
    const changes = [];
    for (const [i, line] of text.split('\n').entries()) {
      for (const [j, str] of line.split('\t').entries()) {
        const key = keys[r + i], ym = months[c + j], value = parseTarget(str);
        if (!key || !ym || Number.isNaN(value)) {
          setIssue(L('لم يتم اللصق. راجع الأرقام وعدد الصفوف والأشهر.', 'Nothing was pasted. Check the amounts and the number of rows and months.'));
          return;
        }
        if (value != null) changes.push({ key, ym, value });
      }
    }
    if (changes.length) apply(changes);
  };
  const display = value => value == null ? '' : showH(value);
  const edit = (event, key, ym) => {
    const value = parseTarget(event.currentTarget.value);
    event.currentTarget.value = display(cells[key]?.[ym]);
    if (Number.isNaN(value)) {
      setIssue(L('أدخل مبلغا غير سالب بالريال حتى منزلتين عشريتين. بقيت القيمة السابقة.', 'Enter an amount of zero or more in SAR with up to two decimal places. The previous value is unchanged.'));
    } else if (value !== (cells[key]?.[ym] ?? null)) {
      apply([{ key, ym, value }]);
    }
  };
  return <>
    {issue && <p role="alert" className="rv-callout rv-callout--warn">{issue}</p>}
    <div className="mt-scroll" tabIndex={0} role="region" aria-label={L('المستهدفات بالريال السعودي', 'Collection targets in SAR')}>
      <table className="mt-grid" data-no-stack="" aria-label={L('مستهدفات الجهات حسب الشهر', 'Monthly targets by entity')}>
        <thead><tr><th scope="col">{L('الجهة', 'Entity')}</th>
          {months.map((ym, i) => <th scope="col" key={ym}>{months.length > 12 ? monthLabel(ym, lang) : labels[i]}</th>)}
          <th scope="col">{L('الإجمالي', 'Total')}</th></tr></thead>
        <tbody>{keys.map((key, r) => {
          const name = targetEntityName(key, lang);
          return <tr key={key}>
            <th scope="row">{name}</th>
            {months.map((ym, c) => {
              const value = cells[key]?.[ym];
              const changed = !!base && value !== base[key]?.[ym];
              return <td key={ym} className={changed ? 'mt-edited' : ''}>
                {onEdit ? <input type="text" size={10} inputMode="decimal" autoComplete="off" dir="ltr" className="mt-input"
                  key={String(value)} defaultValue={display(value)}
                  placeholder="—" aria-label={name + ' · ' + monthLabel(ym, lang)}
                  onFocus={event => {
                    const input = event.currentTarget;
                    input.value = inputH(value);
                    input.select();
                    input.scrollIntoView({ block:'nearest', inline:'nearest' });
                  }}
                  onPaste={event => paste(event, r, c)} onBlur={event => edit(event, key, ym)}
                  onKeyDown={event => {
                    if (event.key === 'Escape') { event.stopPropagation(); event.currentTarget.value = inputH(value); }
                    if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
                  }} /> : <bdi dir="ltr">{showH(value)}</bdi>}
              </td>;
            })}
            <td><bdi dir="ltr">{total(entries(key))}</bdi></td>
          </tr>;
        })}</tbody>
        <tfoot><tr><th scope="row">{L('الإجمالي', 'Total')}</th>
          {months.map(ym => <td key={ym}><bdi dir="ltr">{total(keys.map(k => cells[k]?.[ym]))}</bdi></td>)}
          <td><bdi dir="ltr">{total(keys.flatMap(entries))}</bdi></td>
        </tr></tfoot>
      </table>
    </div>
  </>;
}

export default function MonthlyTargetGrid({ ctx, scopePicker }) {
  const { content, baseContent, viewScope, access, lang, update, canEdit } = ctx;
  const L = (ar, en) => lang === 'ar' ? ar : en;
  const cells = useMemo(() => targetCells(content), [content]);
  const base = useMemo(() => baseContent && targetCells(baseContent), [baseContent]);
  const months = monthRows(content.period).map(r => r.ym);
  const model = allocationTableModel({ content, baseContent, viewScope, geoScope: access.geoScope, lang });
  const selected = model.view?.amanah;
  const keys = orderedKeys(content.scope).filter(key => (!selected || selected === 'all' || selected === key)
    && (!content.target?.masked || content.allocations.some(a => a.entityKey === key)));
  const edit = list => update(c => setTargetCells(c, list));
  return <div className="mt-work">
    <div className="mt-toolbar">
      {scopePicker}
      <span>{L('الخانة الفارغة غير مسجلة. الصفر قيمة مسجلة.', 'A blank cell means no value was entered. Zero counts as a value.')}</span>
      <b>{L('ريال سعودي', 'SAR')}</b>
    </div>
    {keys.length > 0 && months.length > 0 && <TargetTable keys={keys} months={months} cells={cells} lang={lang} base={base} onEdit={canEdit ? edit : null} />}
    {model.mode === 'entities' && <ReferenceDifference ctx={ctx} />}
    {model.mode === 'municipalities' && <details className="mt-muni">
      <summary>{L('التخصيص حسب البلدية', 'Allocation by municipality')}</summary>
      <TabAllocation ctx={ctx} />
    </details>}
  </div>;
}
