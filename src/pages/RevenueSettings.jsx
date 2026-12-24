import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAr } from '../utils/useAr';
import { useAccess } from '../context/AuthContext';
import { useRevenue } from '../context/RevenueContext';
import { usePlans } from '../data/plans/usePlans';
import { refreshPlans } from '../data/plans/planStore';
import { scopeEntityKeys, viewScopeOf } from '../data/plans/planAccess';
import { allocationSummary, emptyContent } from '../data/plans/planRules';
import { samePeriod } from '../data/plans/planMath';
import { alignPeriod, annualReferenceYear, revenueYears, settingsSelection, settingsUrl } from '../data/plans/revenuePeriods';
import { canEditPlan, displayName, isDirty, pickL, requestProblems } from '../components/plans/planUi';
import { milText, scopeChoices } from '../components/plans/editor/editorLogic';
import { submitCreate, submitUpdate } from '../components/plans/planActions';
import { ConfirmDialog } from '../components/plans/PlanDialogs';
import PlanModal from '../components/plans/PlanModal';
import PlanViewScope from '../components/plans/PlanViewScope';
import useUnsavedGuard from '../components/plans/useUnsavedGuard';
import Select from '../components/ui/Select';
import * as api from '../api/plansClient';
import '../styles/plans.css';
import '../styles/revenue-settings.css';

const PlanEditor = lazy(() => import('../components/plans/editor/PlanEditor'));
const yearOf = date => Number(date?.slice(0, 4));

export default function RevenueSettings() {
  const { L, lang } = useAr();
  const access = useAccess();
  const rev = useRevenue();
  const snap = usePlans();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const [notice, setNotice] = useState(null);
  const current = yearOf(rev.cfg.cutoff);
  const requested = Number(query.get('year'));
  const year = Number.isInteger(requested) && requested >= 1990 && requested <= 2200 ? requested : yearOf(rev.scopeEff.to) || current;
  const years = revenueYears(current, snap.plans);
  if (!years.includes(year)) years.push(year);
  const id = query.get('plan');
  const { options, reference, plan, creating } = settingsSelection(snap, year, id);
  const editable = access.gates['planning.update'].allowed && snap.capabilities?.canCreate !== false;
  const [dirtyKey, setDirtyKey] = useState(null);
  const formKey = year + '/' + (creating ? 'new' : plan?.id || '');
  const guard = useUnsavedGuard({ dirty: dirtyKey === formKey, navigate });
  const change = (y, planId) => {
    setNotice(null);
    guard.request(settingsUrl(y, planId));
  };
  const finished = (saved, message) => {
    setDirtyKey(null);
    const nextYear = year >= yearOf(saved.content.period.start) && year <= yearOf(saved.content.period.end)
      ? year : yearOf(saved.content.period.start);
    setNotice({ id: saved.id, ...message });
    navigate(settingsUrl(nextYear, saved.id), { replace: true });
    window.scrollTo(0, 0);
  };
  const ready = snap.status === 'ready' || (snap.status === 'error' && snap.plans.length > 0);
  const canCreate = editable && snap.status === 'ready';
  const active = !!plan && reference.plan?.id === plan.id;
  const selection = creating ? 'new' : plan?.id || '';

  return (
    <div className="rs-page">
      <div className="rs-heading">
        <div>
          <h1 className="page-title">{L('إعدادات الإيرادات', 'Revenue settings')}</h1>
          <p>{L('حدد مستهدف التحصيل ووزعه على الجهات والأشهر حسب فترة الخطة.', 'Set the collection target and distribute it across entities and months for the plan period.')}</p>
        </div>
        <Link className="btn" to={plan ? '/planning/' + encodeURIComponent(plan.id) : '/planning'}>{L('خطة التحصيل والتوقعات', 'Collection plan and forecasts')}</Link>
      </div>
      {snap.status === 'forbidden' ? <p role="alert">{L('لا تملك صلاحية عرض الخطط.', 'You cannot view plans.')}</p>
        : snap.status === 'error' ? <div role="alert" className="rv-callout rv-callout--warn">{L('تعذر تحديث الخطط. أعد المحاولة قبل الحفظ.', 'Could not refresh plans. Retry before saving.')} <button className="btn" onClick={refreshPlans}>{L('إعادة المحاولة', 'Retry')}</button></div>
          : !ready && <p role="status">{L('جار تحميل الإعدادات…', 'Loading settings…')}</p>}
      {ready && <>
        <div className="rs-filters card">
          <label>{L('سنة العرض', 'View year')}
            <Select id="rs-year" className="select" value={year} onChange={e => change(Number(e.target.value))}>
              {years.sort((a, b) => a - b).map(y => <option key={y} value={y}>{y}</option>)}
            </Select>
          </label>
          <label>{L('الخطة والفترة', 'Plan and period')}
            <Select id="rs-plan" className="select" value={selection} onChange={e => change(year, e.target.value)}>
              {!selection && <option value="" disabled>{L('اختر خطة', 'Choose a plan')}</option>}
              {options.map(p => <option key={p.id} value={p.id}>{displayName(p, lang)} · {`\u2066${p.content.period.start} – ${p.content.period.end}\u2069`}{reference.plan?.id === p.id ? L(' · المرجع', ' · Reference') : ''}</option>)}
              {creating && <option value="new">{L('فترة جديدة', 'New period')}</option>}
            </Select>
          </label>
          {canCreate && !creating && <button id="rs-new" className="btn" onClick={() => change(year, 'new')}>{L('فترة جديدة', 'New period')}</button>}
        </div>
        {notice && notice.id === id && <div className={'rv-callout ' + (notice.warn ? 'rv-callout--warn' : 'rs-success')} role="status">{notice.text}</div>}
        {!plan && !creating && <div className="rv-callout rv-callout--warn" role="status">
          {id ? L('الخطة المطلوبة غير متاحة لهذه السنة.', 'This plan is unavailable for that year.') :
            L('لا يوجد مرجع محدد لهذه السنة. اختر إحدى الخطط المحفوظة.', 'There is no designated reference for this year. Choose a saved plan.')}
        </div>}
        {(plan || creating) && (!editable || plan?.masked
          ? <p role="status">{L('تعديل الإعدادات يتطلب صلاحية التخطيط على كامل نطاق الخطة. يمكنك مراجعة الخطة من رابط التوقعات.', 'Editing requires permission across the plan scope. Open the forecasts link to review the plan.')}</p>
          : <SettingsForm key={formKey} year={year} plan={plan} snap={snap} active={active} reference={reference}
              access={access} tab={query.get('tab')} onDirty={changed => { setDirtyKey(changed ? formKey : null); setNotice(null); }} onSaved={finished} />)}
      </>}
      {guard.pending && <ConfirmDialog kind="leave" onClose={guard.stay} onLeave={() => { setDirtyKey(null); guard.proceed(); }} />}
    </div>
  );
}

function SettingsForm({ year, plan, snap, active, reference, access, tab, onDirty, onSaved }) {
  const { L, lang } = useAr();
  const geoScope = access.effectiveScope('planning');
  const ctx = { geoScope, readOnly: access.readOnly };
  const blank = useMemo(() => {
    const choices = scopeChoices(geoScope);
    return emptyContent({ name: L('خطة تحصيل ', 'Collection plan ') + year, year,
      scope: choices.ministryOk ? { kind: 'ministry' } : { kind: 'entities', entityKeys: choices.allowed } });
  }, [year, lang, geoScope]);
  // Pin the revision when editing starts. A background refresh must not advance a draft's revision.
  const [draft, setDraft] = useState(null);
  // Amounts and percentages commit on blur. Allow the same click to blur and save.
  const [pendingInput, setPendingInput] = useState(false);
  const base = draft?.base || plan;
  const saved = base?.content || blank;
  const content = draft?.content || saved;
  const [scope, setScope] = useState({ amanah: 'all', muni: 'all' });
  const vsc = viewScopeOf(scope, { geoScope, universe: scopeEntityKeys(content.scope) });
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState([]);
  const [reset, setReset] = useState(0);
  const editor = useRef(null);
  const annual = annualReferenceYear(content.period);
  const changedPeriod = !!base && !samePeriod(content.period, base.content.period);
  const copy = !base || changedPeriod || !canEditPlan(base, ctx);
  const applyYear = annual || year;
  const canReference = !!snap.capabilities?.canSetReference && !!annual;
  const summary = allocationSummary(content);
  const change = next => {
    const aligned = alignPeriod(next, content.period);
    const changed = isDirty(saved, aligned);
    setDraft(changed ? { base, content: aligned } : null);
    setProblems([]); onDirty(changed);
  };
  const discard = () => {
    setDraft(null); setProblems([]); setDialog(null); onDirty(false); setReset(n => n + 1);
  };
  const askSave = () => {
    const invalid = editor.current?.querySelector('input[aria-invalid="true"]');
    if (invalid) { invalid.focus(); return; }
    if (!draft && plan) return;
    const name = copy && base && content.name === base.content.name
      ? L('إعدادات الإيرادات ', 'Revenue settings ') + content.period.start + ' – ' + content.period.end : content.name;
    setProblems([]);
    setDialog({ kind: 'save', name, apply: canReference && (copy || !active) });
  };
  const save = async () => {
    if (busy) return;
    setBusy(true); setProblems([]);
    const result = copy
      ? await submitCreate({ api, name: dialog.name, copyOf: base?.id, content, plans: snap.plans, ctx })
      : await submitUpdate({ api, plan: base, content, ctx });
    if (!result.ok) {
      if (result.kind === 'conflict') {
        await refreshPlans();
        setProblems([L('تم تعديل الخطة في جلسة أخرى. راجع النسخة المحفوظة قبل إعادة المحاولة.', 'The plan changed in another session. Review the saved version first.')]);
      } else setProblems(result.problems.map(p => pickL(p, lang)));
      setBusy(false);
      return;
    }
    const savedPlan = result.plan;
    let message = { text: L('تم حفظ إعدادات الإيرادات.', 'Revenue settings saved.') };
    if (dialog.apply) {
      try {
        await api.setPlanReference(applyYear, savedPlan.id);
        message.text = L(`تم حفظ الإعدادات وتعيين الخطة مرجعا لعام ${applyYear}.`, `Saved and set as the reference for ${applyYear}.`);
      } catch (err) {
        // The record exists. Never retry creation when only publication failed.
        message = { warn: true, text: L('تم حفظ الخطة، لكن تعذر تعيينها مرجعا. ', 'Plan saved, but setting the reference failed. ') + requestProblems(err).map(p => pickL(p, lang)).join(' ') };
      }
    }
    const fresh = await refreshPlans();
    if (fresh.status !== 'ready') message = { warn: true, text: L('تم الحفظ. أعد تحميل الخطط للتحقق من المرجع.', 'Saved. Reload plans to verify the reference.') };
    discard(); setBusy(false); onSaved(savedPlan, message);
  };
  return <>
    <div className="rs-summary">
      <div><span>{L('فترة الخطة', 'Plan period')}</span><b dir="ltr"><time>{content.period.start || '…'}</time> – <time>{content.period.end || '…'}</time></b></div>
      <div><span>{L('المستهدف بمليون ريال', 'Target in SAR millions')}</span><b dir="ltr">{summary.hasTarget ? milText(summary.target) : '—'}</b></div>
      <div><span>{L('المخصص بمليون ريال', 'Allocated in SAR millions')}</span><b dir="ltr">{milText(summary.allocated)}</b></div>
      <div><span>{L('حالة الخطة', 'Plan status')}</span><b>{draft ? L('تغييرات غير محفوظة', 'Unsaved edits') : plan && !annual ? L('فترة مخصصة', 'Custom period') : active ? L(`مرجع ${year}`, `${year} reference`) : plan ? L('خطة محفوظة', 'Saved plan') : L('فترة جديدة', 'New period')}</b></div>
      <button id="rs-save" className="btn btn-primary" disabled={busy || snap.status !== 'ready' || (!draft && !!plan && !pendingInput)} onClick={askSave}>{L('حفظ الإعدادات', 'Save settings')}</button>
    </div>
    <div className="card rs-form" ref={editor}
      onChange={e => { if (e.target.matches('.pe-amt__in, .pe-pct__in')) setPendingInput(true); }}
      onBlur={() => setPendingInput(false)}>
      <Suspense fallback={<p role="status">{L('جار التحميل…', 'Loading…')}</p>}>
        <PlanEditor key={reset} open inline plan={base} content={content} baseContent={saved} onContentChange={change}
          initialTab={tab || (base ? 'target' : 'basics')} viewScope={vsc}
          scopePicker={<PlanViewScope vsc={vsc} values={vsc} ministry={content.scope.kind === 'ministry'}
            onChange={patch => setScope(s => ({ ...s, ...patch, muni: patch.muni || 'all' }))} />} />
      </Suspense>
      <div className="rs-actions">
        <div>
          <p>{changedPeriod ? L('ستحفظ الفترة الجديدة في خطة مستقلة. راجع توزيع الأشهر ضمن الفترة.', 'The new period will be saved separately. Check its monthly weights.')
            : copy && base ? L('ستحفظ التعديلات في نسخة مستقلة مع الاحتفاظ بالأصل.', 'Changes will be saved as a separate copy.')
              : active ? L('تعتمد الشاشات المرتبطة على القيم المحفوظة في هذه الخطة.', 'Linked views use this plan’s saved values.')
                : L('راجع القيم والتوزيع قبل الحفظ.', 'Check the figures and distribution before saving.')}</p>
          {!annual && <p>{L('الفترة المخصصة متاحة في التخطيط. المقارنة السنوية في قمرة القيادة تتطلب سنة كاملة.', 'Custom periods are available in Planning. The annual cockpit comparison requires a full calendar year.')}</p>}
        </div>
        {draft && <button className="btn" onClick={() => setDialog({ kind: 'discard' })}>{L('تجاهل التعديلات', 'Discard edits')}</button>}
        {!draft && plan && canReference && (!active || reference.source !== 'configured')
          ? <button className="btn" id="rs-publish" onClick={() => setDialog({ kind: 'reference' })} disabled={snap.status !== 'ready'}>{L('تعيين الخطة مرجعا للسنة', 'Set as year reference')}</button> : null}
      </div>
    </div>
    {dialog?.kind === 'discard' && <ConfirmDialog kind="discard" onClose={() => setDialog(null)} onDone={discard} />}
    {dialog?.kind === 'reference' && <ConfirmDialog kind="reference" plan={plan} years={[year]} onClose={() => setDialog(null)} onDone={() => {
      setDialog(null); onSaved(plan, { text: L('تم تعيين مرجع السنة.', 'Year reference updated.') });
    }} />}
    {dialog?.kind === 'save' && <PlanModal title={L('حفظ إعدادات الإيرادات', 'Save revenue settings')} subtitle={<bdi dir="ltr">{content.period.start} – {content.period.end}</bdi>}
      dismissible={!busy} onClose={() => setDialog(null)} footer={<>
        <button className="btn" disabled={busy} onClick={() => setDialog(null)}>{L('إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" id="rs-confirm" disabled={busy} onClick={save}>{busy ? L('جار الحفظ…', 'Saving…') : dialog.apply ? L('حفظ وتطبيق', 'Save and apply') : L('حفظ', 'Save')}</button>
      </>}>
      {copy ? <label className="pln-field">{L('اسم الخطة الجديدة', 'New plan name')}<input className="pln-input" maxLength={80} value={dialog.name} disabled={busy} data-autofocus onChange={e => setDialog({ ...dialog, name: e.target.value })} /></label> : <strong>{content.name}</strong>}
      {canReference && (copy || !active) ? <label className="pln-check">
        <input type="checkbox" id="rs-apply" checked={dialog.apply} disabled={busy} onChange={e => setDialog({ ...dialog, apply: e.target.checked })} />
        {L(`استخدام هذه الخطة مرجعا لعام ${applyYear} في قمرة القيادة والتقارير والمراجعة لكل المستخدمين حسب صلاحياتهم.`, `Use this plan as the ${applyYear} reference for the cockpit, reports and reviews, subject to each user's access.`)}
      </label> : active && !copy && <p>{L('سيتغير المستهدف أو التوزيع في الشاشات التي تعتمد على هذه الخطة بعد الحفظ.', 'Saving updates the screens that use this plan.')}</p>}
      {problems.length > 0 && <ul role="alert" className="pln-problems">{problems.map((s, i) => <li key={i}>{s}</li>)}</ul>}
    </PlanModal>}
  </>;
}
