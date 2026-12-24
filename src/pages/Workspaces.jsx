import React, { useState } from 'react';
import Select from '../components/ui/Select';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { NoPermission } from '../components/access/AccessGuards';
import { useAccess } from '../context/AuthContext';
import { useRevenue } from '../context/RevenueContext';
import { useAr } from '../utils/useAr';
import { analysisPath } from '../utils/paths';
import { RecordLink } from '../utils/returnContext';
import { analysisEntry } from '../data/workspaceNavigation';
import { useNcStore } from '../components/analysis/nc/useNcStore';
import SystemIcon from '../finance/components/SystemIcon';
import '../styles/workspaces.css';

const normalize = text => text.toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/(^|\s)(?:وال|ال)(?=[ء-ي])/g, '$1').trim();

function AnalysisPicker({ tab, label }) {
  const { L, lang } = useAr();
  const rev = useRevenue();
  const { list } = useNcStore();
  return (
    <section className="card card-pad iim-analysis-picker">
      <h1 className="page-title">{label}</h1>
      <p>{list.length ? L('اختر التحليل الذي تريد فتحه.', 'Choose an analysis to open.') : L('لا يوجد تحليل محفوظ بعد. ابدأ تحليلا جديدا لعرض النتائج.', 'No saved analyses yet. Start a new analysis to see results.')}</p>
      <button className="btn btn-primary" type="button" disabled={!rev.ready} onClick={() => rev.startAnalysis('noncollection', {}, { origin: 'workspace-analysis:' + tab })}>
        {L('بدء تحليل جديد', 'Start a new analysis')}
      </button>
      {list.map(({ id, updatedAt, versions }) => (
        <RecordLink className="iim-workspace-link" key={id} label={label} to={analysisPath(id) + '?tab=' + tab}>
          {new Date(updatedAt).toLocaleString(lang, { timeZone: 'Asia/Riyadh' })} · {L('الإصدار', 'Version')} {versions.at(-1)?.n}
        </RecordLink>
      ))}
    </section>
  );
}

export default function Workspaces() {
  const { L, ar } = useAr();
  const { can } = useAccess();
  const cards = useOutletContext();
  const [params] = useSearchParams();
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const tab = params.get('analysis');
  if (tab && !can('invoices_uncollected')) return <NoPermission modules={['invoices_uncollected']} />;
  const analysis = analysisEntry(tab) && cards.find(card => card.key === 'analysis');
  if (analysis) return <AnalysisPicker tab={tab} label={analysis.label} />;

  const match = text => normalize(text).includes(normalize(query));
  const visible = cards.filter(card => (!area || card.key === area)
    && (match(card.label + ' ' + card.hint) || card.items.some(item => match(item.label))));
  // Keep short entry cards together, followed by the multi-action groups.
  visible.sort((a, b) => a.items.length - b.items.length);
  const upload = cards.find(card => card.key === 'exclusions')?.items.find(item => item.action === 'exclusion.upload');
  return (
    <div className="iim-workspaces">
      <div className="iim-workspace-bar">
        <div className="iim-workspace-title">
          <h1>{L('مساحات العمل', 'Workspaces')}</h1>
          <p>{L('إدارة الفواتير والتحصيل ومتابعة التنفيذ والتخطيط.', 'Manage invoices and collections, track enforcement and plan collections.')}</p>
        </div>
        <label className="iim-workspace-search">
          <SystemIcon name="search" size={20} />
          <input type="search" aria-label={L('البحث في مساحات العمل', 'Search workspaces')} placeholder={L('ابحث عن شاشة أو مهمة', 'Search for a screen or task')} value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <Select value={area} aria-label={L('اختر مساحة العمل', 'Choose a workspace')} onChange={e => { setArea(e.target.value); setQuery(''); }}>
          <option value="">{L('جميع المساحات', 'All workspaces')}</option>
          {cards.map(card => <option key={card.key} value={card.key}>{card.label}</option>)}
        </Select>
        {upload && <Link to={upload.to}>{upload.label}</Link>}
        {can('smart_reports') && <Link className="iim-workspace-assistant" to="/assistant" state={{ assistantFrom: '/workspaces' }}><SystemIcon name="assistant" size={18} />{L('مساعد التحصيل', 'Collection assistant')}</Link>}
      </div>
      <div className="iim-workspace-grid">
        {visible.map(({ key, icon, label, hint, items }) => (
          <section key={key} aria-labelledby={'workspace-' + key} className={`iim-workspace${items.length === 1 ? ' iim-workspace--single' : ''}`}>
            <div className="iim-workspace-info">
              <span className="iim-workspace-icon"><SystemIcon name={icon} size={21} /></span>
              <div><h2 id={'workspace-' + key}>{label}</h2><p>{hint}</p></div>
            </div>
            <div className="iim-workspace-actions">
              {items.map(item => (
                <Link className="iim-workspace-link" key={item.to} to={item.to}>
                  {item.label}<SystemIcon name={ar ? 'arrow' : 'next'} size={16} />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
      {!visible.length && <div className="iim-workspace-empty" role="status">
        <p>{L('لم نجد شاشة مطابقة.', 'No matching screens found.')}</p>
        <button type="button" className="btn" onClick={() => { setQuery(''); setArea(''); }}>{L('عرض جميع المساحات', 'Show all workspaces')}</button>
      </div>}
    </div>
  );
}
