import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAr } from '../utils/useAr';
import { useRevenue } from '../context/RevenueContext';
import { useDecisions } from '../data/useDecisions';
import { filterItems } from '../data/decisionRoom';
import { ItemRow } from '../components/decisions/DecisionParts';
import { DataStatus } from '../components/revenue/RevenueUI';
import { AsyncBlock } from '../components/strategic/AsyncState';
import FilterChips from '../components/strategic/FilterChips';
import WorkspaceNavigation from '../finance/components/WorkspaceNavigation';
import DecisionRoom from './DecisionRoom';

export default function Review({ decisionRoom = false }) {
  const { L, count, ar } = useAr();
  const rev = useRevenue();
  const D = useDecisions();
  const [params, setParams] = useSearchParams();
  const queues = [
    { key: 'high', label: L('البنود عالية الأولوية', 'High-priority items'), filter: { priority: 'high' },
      empty: L('لا توجد بنود عالية الأولوية في النطاق الحالي.', 'No high-priority items in this scope.') },
    { key: 'pending', label: L('بانتظار المتابعة', 'Awaiting follow-up'), filter: { flag: 'flagged' },
      empty: L('لا توجد بنود بانتظار المتابعة. عند وضع علامة للمتابعة على بند، سيظهر هنا.', 'No items are awaiting follow-up. Flag an item for follow-up to see it here.') },
    { key: 'completed', label: L('تمت المتابعة', 'Followed up'), filter: { flag: 'followed_up' },
      empty: L('لم تسجل متابعة لأي بند في النطاق الحالي.', 'No follow-up has been recorded in this scope.') }
  ].map(queue => ({ ...queue, to: '/review?view=' + queue.key, items: filterItems(D.items, queue.filter) }));
  const room = { to: '/decisions', label: L('غرفة القرارات', 'Decision room') };
  const selected = decisionRoom ? room : queues.find(queue => queue.key === params.get('view')) || queues[0];
  const ready = D.ready && !rev.loading && !rev.loadError && !D.error;
  const group = {
    label: L('المراجعة والمتابعة', 'Review & follow-up'),
    items: [room, ...queues.map(({ to, label, items }) => ({ to, label: ready ? label + ' (' + count(items.length) + ')' : label }))]
  };
  return (
    <div className="st-page dr-page iim-review" dir={ar ? 'rtl' : 'ltr'}>
      <WorkspaceNavigation group={group} isActive={item => item.to === selected.to} />
      {decisionRoom
        ? <DecisionRoom D={D} />
        : <ReviewQueue D={D} rev={rev} ready={ready} selected={selected} params={params} setParams={setParams} />}
    </div>
  );
}

function ReviewQueue({ D, rev, ready, selected, params, setParams }) {
  const titles = new Map(D.items.map(item => [item.key, item.title]));
  const toggle = key => {
    const next = new URLSearchParams(params);
    if (next.get('item') === key) next.delete('item');
    else next.set('item', key);
    setParams(next, { replace: true });
  };
  return (
    <>
      <h1 className="page-title">{selected.label}</h1>
      {rev.ready && <FilterChips />}
      <DataStatus />
      <AsyncBlock state={{ data: ready, loading: D.loading || rev.loading, error: D.error || rev.loadError }} onRetry={rev.retryLoad}>
        {ready && <section className="dr-list" aria-label={selected.label}>
          {selected.items.map(item => <ItemRow key={item.key} it={item} D={D} open={params.get('item') === item.key}
            onToggle={() => toggle(item.key)} titleOf={key => titles.get(key)} />)}
          {!selected.items.length && <div role="status" className="card card-pad rv-empty">{selected.empty}</div>}
        </section>}
      </AsyncBlock>
    </>
  );
}
