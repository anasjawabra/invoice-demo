// System-wide invoice and collection assistant. Legacy report URLs redirect here.
import React from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useRevenue } from '../context/RevenueContext';
import { Skeleton } from '../components/strategic/AsyncState';
import SmartReports from './SmartReports';
import { useL } from '../utils/bi';
import { useAccess } from '../context/AuthContext';
import { canOpenRoute } from '../data/accessModel';

export default function SmartReportsPage() {
  const rev = useRevenue();
  const { L } = useL(); const { state } = useLocation(); const { can } = useAccess();
  const back = typeof state?.assistantFrom === 'string' && state.assistantFrom.startsWith('/') && !state.assistantFrom.startsWith('//') && canOpenRoute(state.assistantFrom.split('?')[0], can) ? state.assistantFrom : null;
  const [sp, setSp] = useSearchParams();
  if (sp.get('view') === 'reports' && !sp.has('q')) return <Navigate to="/reports" replace />;
  return (
    <div className="st-page iim-assistant-page">
      {back && <div className="iim-assistant-origin"><Link className="btn btn-sm" to={back}>{L('Return to previous page', 'العودة إلى الصفحة السابقة')}</Link></div>}
      {!rev.ready ? <div role="status"><Skeleton height={220} /></div>
        : <SmartReports initialQuery={sp.get('q')} onQueryConsumed={() => { const n = new URLSearchParams(sp); n.delete('q'); setSp(n, { replace: true }); }} />}
    </div>
  );
}
