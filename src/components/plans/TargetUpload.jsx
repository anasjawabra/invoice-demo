import React, { useRef, useState } from 'react';
import { useAr } from '../../utils/useAr';
import Select from '../ui/Select';
import { TargetTable } from './editor/MonthlyTargetGrid';
import { isCalendarYear } from '../../data/plans/planMath';
import { MINISTRY_TARGET_KEY, orderedKeys, setTargetCells, showH, sumH, targetCells } from '../../data/plans/monthlyTargets';
import { MONTHS, downloadTargetTemplate, parseTargetFile } from '../../data/plans/targetWorkbook';
import { monthLabel } from './editor/TabMonthly';

export default function TargetUpload({ saved, year, content, onChange, onSave, dirty }) {
  const { L, lang } = useAr();
  const prior = saved.target?.upload;
  const [cadence,setCadence] = useState(prior?.cadence || 'annual');
  const [slot,setSlot] = useState(prior?.slot || 1);
  const [preview,setPreview] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const input = useRef(null);
  const keys = orderedKeys(saved.scope);
  const labels = { annual:L('سنوي','Annual'), quarterly:L('ربعي','Quarterly'), monthly:L('شهري','Monthly') };
  const periodText = (type, n) => type === 'annual' ? String(year) : type === 'quarterly'
    ? L('الربع ', 'Q') + n : monthLabel(year + '-' + String(n).padStart(2,'0'), lang);
  const reset = () => {
    setError(''); setPreview(null);
    if (input.current) input.current.value = '';
    if (dirty) onChange(saved);
  };
  const read = async file => {
    if (!file) return;
    setBusy(true); setError(''); setPreview(null);
    if (dirty) onChange(saved);
    try {
      const data = await parseTargetFile(file, { year, cadence, slot, keys, lang });
      const upload = { name:file.name, at:new Date().toISOString(), year, cadence, slot };
      const next = setTargetCells(saved, data.changes, upload);
      const affected = new Set(data.changes.map(c => c.key));
      const before = targetCells(saved);
      const replacements = data.changes.filter(c => before[c.key]?.[c.ym] != null && before[c.key][c.ym] !== c.value).length;
      onChange(next);
      setPreview({ ...data, keys:keys.filter(key => affected.has(key)), replacements, total:sumH(data.changes.map(c => c.value)) });
    } catch (e) {
      setError(e.message === 'target_overflow' ? L('إجمالي الملف يتجاوز الحد المدعوم.', 'The file total exceeds the supported limit.') : e.message);
      input.current.value = '';
    } finally { setBusy(false); }
  };
  if (!isCalendarYear(saved.period)) return <p role="alert">{L('اختر خطة سنة كاملة أو أنشئ فترة سنوية جديدة للرفع.', 'Choose a plan for a full calendar year or create a new annual period before uploading.')}</p>;
  return <div className="mt-work mt-upload">
    <div className="mt-upload-head">
      <h2>{L('قالب مستهدفات التحصيل', 'Collection targets template')}</h2>
      <button type="button" className="btn" disabled={busy} onClick={async () => {
        try { await downloadTargetTemplate(saved.scope, year, cadence, slot); }
        catch { setError(L('تعذر تنزيل القالب.', 'Could not download the template.')); }
      }}>{L('تنزيل قالب Excel', 'Download Excel template')}</button>
    </div>
    <div className="mt-upload-fields">
      <label>{L('دورية الرفع', 'Frequency')}<Select id="mt-cadence" value={cadence} disabled={busy} onChange={e => { reset(); setSlot(1); setCadence(e.target.value); }}>
        {Object.entries(labels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
      </Select></label>
      {cadence !== 'annual' && <label>{L('الفترة', 'Period')}<Select id="mt-slot" value={slot} disabled={busy} onChange={e => { reset(); setSlot(Number(e.target.value)); }}>
        {Array.from({length: cadence === 'monthly' ? MONTHS.length : 4}, (_,i) => <option key={i} value={i+1}>{periodText(cadence, i+1)}</option>)}
      </Select></label>}
      <label className="mt-file">{L('ملف المستهدفات', 'Targets file')}<input ref={input} type="file" id="mt-file" accept=".xlsx" disabled={busy} onChange={e => read(e.target.files[0])} /></label>
    </div>
    <p>{L('يتم جمع بنود كل جهة بالريال لكل شهر محدد. الشهر الفارغ بالكامل يبقى كما هو، والصفر يستبدل القيمة السابقة.', 'For each selected month, the system adds up each entity’s revenue items in SAR. Leave the entire month blank to keep the current value. Enter zero to replace it with zero.')}</p>
    {keys.includes(MINISTRY_TARGET_KEY) && <p>{L('تجمع مبالغ الوزارة والديوان العام وقطاع الإسكان في مستهدف واحد لكل شهر.', 'Ministry, Diwan and Housing entries share a single monthly target.')}</p>}
    {prior && <p>{L('آخر ملف محفوظ', 'Last saved file')} · <bdi>{prior.name}</bdi> · {labels[prior.cadence]} · {periodText(prior.cadence,prior.slot)} · {prior.at.slice(0,10)}</p>}
    {busy && <p role="status">{L('جار فحص الملف…','Checking file…')}</p>}
    {error && <p className="rv-callout rv-callout--warn" role="alert">{error}</p>}
    {preview && <>
      <div className="mt-upload-head" role="status"><h2>{L('معاينة قبل الحفظ','Preview before saving')}</h2>
        <button className="btn" onClick={reset}>{L('إلغاء الرفع','Cancel upload')}</button>
      </div>
      <p>{L('عدد الجهات','Entities')} {preview.keys.length} · {L('الخلايا الواردة','Cells in the file')} {preview.changes.length} · {L('قيم سابقة ستتغير','Existing values to replace')} {preview.replacements} · {L('إجمالي الملف للفترة','File total for the period')} <bdi>{showH(preview.total)}</bdi> {L('ريال','SAR')}</p>
      {preview.rounded > 0 && <small>{L('تم تقريب مبالغ البنود لأقرب هللة قبل جمعها حسب طريقة المالية.', 'The system rounded each revenue item to the nearest halala before adding the amounts, as in Finance.')}</small>}
      <TargetTable keys={preview.keys} months={preview.months} cells={targetCells(content)} base={targetCells(saved)} lang={lang} />
      <button className="btn btn-primary" disabled={!dirty} onClick={onSave}>{L('حفظ المستهدفات','Save targets')}</button>
    </>}
  </div>;
}
