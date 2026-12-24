import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAr } from '../utils/useAr';
import { useRevenue } from '../context/RevenueContext';
import { FIXED_REPORTS, LEGACY_SECTION_TO_REPORT } from '../data/fixedReports';
import FixedReports from '../components/insights/FixedReports';
import { DataStatus } from '../components/revenue/RevenueUI';
import FilterChips from '../components/strategic/FilterChips';
import { AsyncBlock } from '../components/strategic/AsyncState';

export default function Reports() {
  const { L } = useAr();
  const rev = useRevenue();
  const [params, setParams] = useSearchParams();
  const key = params.get('r') || params.get('report') || LEGACY_SECTION_TO_REPORT[params.get('section')];
  const report = FIXED_REPORTS.find(entry => entry.key === key);
  const setReport = r => setParams(r ? { r } : {});
  const ready = rev.ready && !rev.loading && !rev.loadError;
  return (
    <div className="st-page iim-report-center">
      <h1 className="page-title">{L('التقارير', 'Reports')}</h1>
      {rev.ready && <FilterChips />}
      <DataStatus />
      <AsyncBlock state={{ data: ready, loading: rev.loading, error: rev.loadError }} onRetry={rev.retryLoad}>
        {ready && <FixedReports reportKey={report?.key} setReport={setReport} />}
      </AsyncBlock>
    </div>
  );
}
