import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useL } from '../utils/bi';
import { useAsync } from '../utils/useAsync';
import { contractSar } from '../utils/contractMoney';
import { useRevenue } from '../context/RevenueContext';
import { invoicePath } from '../utils/paths';

// Read only explicit Tahseel/Furas matches, under the existing invoice permissions.
// The contract preview keeps its own independent, browser-only data source.
export default function MatchedInvoices({ number }) {
  const rev = useRevenue();
  const { L, ar } = useL();
  const allowed = rev.meta?.primarySource === 'TAHSEEL' && rev.can('invoices_collected');
  const [page,setPage] = useState(0);
  const {data,error,loading} = useAsync(async () => allowed
    ? rev.data.list(rev.scopeEff, { filters:{tahseelContract:number,allPeriods:true},page,pageSize:20 })
    : null, [allowed,rev.data,rev.scopeEff,number,page]);
  if (!allowed) return null;
  if (loading || error) return <p>{error ? L('Invoice matches unavailable','تعذر عرض الفواتير المرتبطة') : L('Loading invoices','جار تحميل الفواتير')}</p>;
  if (!data?.total) return <p>{L('No verified Tahseel link in scope.','لا توجد فاتورة تحصيل مرتبطة ومؤكدة ضمن النطاق.')}</p>;
  return <div>
    <h3>{L('Confirmed Tahseel matches','فواتير تحصيل المرتبطة')}</h3>
    <ul className="fu-bills">{data.rows.map(row=><li key={row.id}>
      <Link to={invoicePath(row.id)} dir="ltr">{row.invoiceNo}</Link>
      <span>{ar ? row.amanahAr : row.amanahEn}</span>
      <span>{L('Billed','المفوتر')} {contractSar(row.gross,ar)}</span>
      <span>{L('Collected','المحصل')} {contractSar(row.collected,ar)}</span>
    </li>)}</ul>
    {page>0 && <button type="button" onClick={()=>setPage(page-1)}>{L('Previous','السابق')}</button>}
    {(page+1)*20<data.total && <button type="button" onClick={()=>setPage(page+1)}>{L('Next','التالي')}</button>}
  </div>;
}
