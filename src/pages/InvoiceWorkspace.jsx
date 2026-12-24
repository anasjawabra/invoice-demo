import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAccess } from '../context/AuthContext';
import { invoiceListOrigin } from '../data/workspaceNavigation';
import { useAr } from '../utils/useAr';
import RecordDialog from '../components/record/RecordDialog';
import Collection from './Collection';
import Invoices from './Invoices';
import InvoicePage from './InvoicePage';

// All three URLs retain their own route guards. Keep the original list mounted
// while the record uses its normal URL, params, data and permissions.
export default function InvoiceWorkspace() {
  const loc = useLocation();
  const { L } = useAr();
  const { can } = useAccess();
  const origin = invoiceListOrigin(loc, can);
  const path = origin?.path || loc.pathname;
  if (path !== '/collection' && path !== '/invoices') return <InvoicePage />;

  const List = path === '/collection' ? Collection : Invoices;
  return (
    <>
      <List backgroundParams={origin ? new URLSearchParams(origin.search) : null} />
      {origin && <RecordDialog title={L('تفاصيل الفاتورة', 'Invoice details')} record={InvoicePage} />}
    </>
  );
}
