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
import { alignPeriod, annualReferenceYear, revenueYears, settingsSelection, settingsUrl, planViewUrl } from '../data/plans/revenuePeriods';
import { canEditPlan, displayName, isDirty, pickL, requestProblems } from '../components/plans/planUi';
import { showH } from '../data/plans/monthlyTargets';
import { scopeChoices } from '../components/plans/editor/editorLogic';
import { submitCreate, submitUpdate } from '../components/plans/planActions';
import { ConfirmDialog } from '../components/plans/PlanDialogs';
import PlanModal from '../components/plans/PlanModal';
import { useUrlFilters } from '../components/filters';
import PlanViewScope from '../components/plans/PlanViewScope';
import useUnsavedGuard from '../components/plans/useUnsavedGuard';
import Select from '../components/ui/Select';
import * as api from '../api/plansClient';
import '../styles/plans.css';
import '../styles/revenue-settings.css';

const TargetUpload = lazy(() => import('../components/plans/TargetUpload'));
const PlanEditor = lazy(() => import('../components/plans/editor/PlanEditor'));
const yearOf = date => Number(date?.slice(0, 4));

export default function RevenueSettings({ uploadMode = false }) {
  const access = useAccess();
  const { L } = useAr();
  if (uploadMode && !(access.gates['data.upload'].allowed && access.gates['planning.update'].allowed))
    return <p role="status">{L('يتطلب رفع المستهدفات صلاحية رفع البيانات وتعديل الخطط.', 'To upload targets, you need permission to upload data and edit plans.')}</p>;
  return <SettingsPage key={String(uploadMode)} uploadMode={uploadMode} />;
}

function SettingsPage({ uploadMode }) {
  const { L, lang } = useAr();
  const access = useAccess();
  const rev = useRevenue();
  const snap = usePlans();
  const [query] = useSearchParams();
  const [tab, setTab] = useState(query.get('tab') || 'allocation');
  const navigate = useNavigate();
  const [notice, setNotice] = useState(null);
  const current = yearOf(rev.cfg.cutoff);
  const requested = Number(query.get('year'));
  const year = Number.isInteger(requested) && requested >= 1990 && requested <= 2200 ? requested : yearOf(rev.scopeEff.to) || current;
  const years = revenueYears(current, snap.plans);
  if (!years.includes(year)) years.push(year);
  const id = query.get('plan');
  const { options, reference, plan, creating } = settingsSelection(snap, year, id);
  const scope = useUrlFilters({ keys: ['amanah', 'muni'], defaults: { amanah: 'all', muni: 'all' } });
  const view = viewScopeOf(scope.values, { geoScope: access.effectiveScope('planning'),
    universe: plan ? scopeEntityKeys(plan.content.scope) : undefined });
  const urlFor = (y, planId, upload = uploadMode) => {
    const path = settingsUrl(y, planId, view);
    return upload ? path.replace('/revenue-settings', '/revenue-targets') : path;
  };
  const editable = access.gates['planning.update'].allowed && snap.capabilities?.canCreate !== false;
  const [dirtyKey, setDirtyKey] = useState(null);
  const formKey = year + '/' + (creating ? 'new' : plan?.id || '');
  const guard = useUnsavedGuard({ dirty: dirtyKey === formKey, navigate });
  const change = (y, planId) => {
    setNotice(null);
    guard.request(urlFor(y, planId));
  };
  const finished = (saved, message) => {
    setDirtyKey(null);
    const nextYear = year >= yearOf(saved.content.period.start) && year <= yearOf(saved.content.period.end)
      ? year : yearOf(saved.content.period.start);
    setNotice({ id: saved.id, ...message });
    navigate(urlFor(nextYear, saved.id), { replace: true });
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
          <h1 className="page-title">{uploadMode ? L('رفع المستهدفات', 'Target uploads') : L('إعدادات الإيرادات', 'Revenue settings')}</h1>
          <p>{uploadMode ? L('اختر السنة ودورية الرفع، ثم راجع البيانات قبل الحفظ.', 'Choose a year and frequency, then review the targets before saving.') : L('اختر السنة وأدخل المبالغ الشهرية لكل جهة بالريال السعودي.', 'Choose a year and enter monthly amounts for each entity in SAR.')}</p>
        </div>
        <div className="rs-shortcuts">
        {uploadMode ? <Link className="btn" to={urlFor(year, selection, false)}>{L('إعدادات الإيرادات','Revenue settings')}</Link>
          : access.gates['data.upload'].allowed && editable && <Link className="btn" to={urlFor(year, selection, true)}>{L('رفع المستهدفات من Excel','Upload targets from Excel')}</Link>}
        <Link className="btn" to={planViewUrl(plan ? '/planning/' + encodeURIComponent(plan.id) : '/planning?year=' + year, view)}>{L('خطة التحصيل والتوقعات', 'Collection plan and forecasts')}</Link>
        </div>
      </div>
      {snap.status === 'forbidden' ? <p role="alert">{L('لا تملك صلاحية عرض الخطط.', 'You cannot view plans.')}</p>
        : snap.status === 'error' ? <div role="alert" className="rv-callout rv-callout--warn">{L('تعذر تحديث الخطط. أعد المحاولة قبل الحفظ.', 'Could not refresh the plans. Try again before saving.')} <button className="btn" onClick={refreshPlans}>{L('إعادة المحاولة', 'Retry')}</button></div>
          : !ready && <p role="status">{L('جار تحميل الإعدادات…', 'Loading settings…')}</p>}
      {ready && <>
        <div className="rs-filters card">
          <label>{L('سنة العرض', 'Year to display')}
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
          : <SettingsForm key={formKey} scope={scope} year={year} plan={plan} snap={snap} active={active} reference={reference}
              access={access} tab={tab} onTabChange={setTab} uploadMode={uploadMode} onDirty={changed => { setDirtyKey(changed ? formKey : null); setNotice(null); }} onSaved={finished} />)}
      </>}
      {guard.pending && <ConfirmDialog kind="leave" onClose={guard.stay} onLeave={() => { setDirtyKey(null); guard.proceed(); }} />}
    </div>
  );
}

function SettingsForm({ scope, year, plan, snap, active, reference, access, tab, onTabChange, uploadMode, onDirty, onSaved }) {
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
  const vsc = viewScopeOf(scope.values, { geoScope, universe: scopeEntityKeys(content.scope) });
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
    if (!draft && (plan || uploadMode)) return;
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
        setProblems([L('تم تعديل الخطة في جلسة أخرى. راجع النسخة المحفوظة قبل إعادة المحاولة.', 'This plan was updated in another session. Review the saved version before trying again.')]);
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
        message = { warn: true, text: L('تم حفظ الخطة، لكن تعذر تعيينها مرجعا. ', 'The plan was saved but could not be set as the reference plan. ') + requestProblems(err).map(p => pickL(p, lang)).join(' ') };
      }
    }
    const fresh = await refreshPlans();
    if (fresh.status !== 'ready') message = { warn: true, text: L('تم الحفظ. أعد تحميل الخطط للتحقق من المرجع.', 'Saved. Reload plans to verify the reference.') };
    discard(); setBusy(false); onSaved(savedPlan, message);
  };
  return <>
    <div className="rs-summary">
      <div><span>{L('فترة الخطة', 'Plan period')}</span><b dir="ltr"><time>{content.period.start || '…'}</time> – <time>{content.period.end || '…'}</time></b></div>
      <div><span>{L('إجمالي مستهدف الخطة بالريال', 'Plan total in SAR')}</span><b dir="ltr">{summary.count ? showH(Math.round(summary.allocated * 100)) : '—'}</b></div>
      <div><span>{L('حالة الخطة', 'Plan status')}</span><b>{draft ? L('تغييرات غير محفوظة', 'Unsaved changes') : plan && !annual ? L('فترة مخصصة', 'Custom period') : active ? L(`مرجع ${year}`, `${year} reference`) : plan ? L('خطة محفوظة', 'Saved plan') : L('فترة جديدة', 'New period')}</b></div>
      <button id="rs-save" className="btn btn-primary" disabled={busy || snap.status !== 'ready' || (!draft && (uploadMode || (!!plan && !pendingInput)))} onClick={askSave}>{L('حفظ الإعدادات', 'Save settings')}</button>
    </div>
    <div className="card rs-form" ref={editor}
      onChange={e => { if (e.target.matches('.pe-amt__in, .pe-pct__in, .mt-input')) setPendingInput(true); }}
      onBlur={() => setPendingInput(false)}>
      <Suspense fallback={<p role="status">{L('جار التحميل…', 'Loading…')}</p>}>
        {uploadMode ? <TargetUpload key={reset} saved={saved} year={year} content={content} dirty={!!draft} onChange={change} onSave={askSave} />
          : <PlanEditor key={reset} open inline onTabChange={onTabChange} plan={base} content={content} baseContent={saved} onContentChange={change}
          initialTab={tab} viewScope={vsc}
          scopePicker={<PlanViewScope vsc={vsc} values={vsc} ministry={content.scope.kind === 'ministry'}
            onChange={patch => scope.setValues({ ...patch, muni: patch.muni || 'all' })} />} />}
      </Suspense>
      <div className="rs-actions">
        <div>
          <p>{changedPeriod ? L('ستحفظ الفترة الجديدة في خطة مستقلة. راجع مبالغ الشهور ضمن الفترة.', 'The new period will be saved separately. Check its monthly amounts.')
            : copy && base ? L('ستحفظ التعديلات في نسخة مستقلة مع الاحتفاظ بالأصل.', 'Changes will be saved in a separate copy. The original plan will be preserved.')
              : active ? L('تعتمد الشاشات المرتبطة على القيم المحفوظة في هذه الخطة.', 'Linked views use this plan’s saved values.')
                : L('راجع القيم والتوزيع قبل الحفظ.', 'Check the figures and distribution before saving.')}</p>
          {!annual && <p>{L('الفترة المخصصة متاحة في التخطيط. المقارنة السنوية في قمرة القيادة تتطلب سنة كاملة.', 'You can use custom periods in planning. Annual comparisons on the executive dashboard require a full calendar year.')}</p>}
        </div>
        {draft && <button className="btn" onClick={() => setDialog({ kind: 'discard' })}>{L('تجاهل التعديلات', 'Discard changes')}</button>}
        {!draft && plan && canReference && (!active || reference.source !== 'configured')
          ? <button className="btn" id="rs-publish" onClick={() => setDialog({ kind: 'reference' })} disabled={snap.status !== 'ready'}>{L('تعيين الخطة مرجعا للسنة', 'Set as reference plan for the year')}</button> : null}
      </div>
    </div>
    {dialog?.kind === 'discard' && <ConfirmDialog kind="discard" onClose={() => setDialog(null)} onDone={discard} />}
    {dialog?.kind === 'reference' && <ConfirmDialog kind="reference" plan={plan} years={[year]} onClose={() => setDialog(null)} onDone={() => {
      setDialog(null); onSaved(plan, { text: L('تم تعيين مرجع السنة.', 'Reference plan for the year updated.') });
    }} />}
    {dialog?.kind === 'save' && <PlanModal title={L('حفظ إعدادات الإيرادات', 'Save revenue settings')} subtitle={<bdi dir="ltr">{content.period.start} – {content.period.end}</bdi>}
      dismissible={!busy} onClose={() => setDialog(null)} footer={<>
        <button className="btn" disabled={busy} onClick={() => setDialog(null)}>{L('إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" id="rs-confirm" disabled={busy} onClick={save}>{busy ? L('جار الحفظ…', 'Saving…') : dialog.apply ? L('حفظ وتطبيق', 'Save and apply') : L('حفظ', 'Save')}</button>
      </>}>
      {copy ? <label className="pln-field">{L('اسم الخطة الجديدة', 'New plan name')}<input className="pln-input" maxLength={80} value={dialog.name} disabled={busy} data-autofocus onChange={e => setDialog({ ...dialog, name: e.target.value })} /></label> : <strong>{content.name}</strong>}
      {canReference && (copy || !active) ? <label className="pln-check">
        <input type="checkbox" id="rs-apply" checked={dialog.apply} disabled={busy} onChange={e => setDialog({ ...dialog, apply: e.target.checked })} />
        {L(`استخدام هذه الخطة مرجعا لعام ${applyYear} في قمرة القيادة والتقارير والمراجعة لكل المستخدمين حسب صلاحياتهم.`, `Use this plan as the ${applyYear} reference plan for the executive dashboard, reports and reviews. Each user sees only the data they can access.`)}
      </label> : active && !copy && <p>{L('سيتغير المستهدف أو التوزيع في الشاشات التي تعتمد على هذه الخطة بعد الحفظ.', 'Saving will update the target or allocation on all screens that use this plan.')}</p>}
      {problems.length > 0 && <ul role="alert" className="pln-problems">{problems.map((s, i) => <li key={i}>{s}</li>)}</ul>}
    </PlanModal>}
  </>;
}
