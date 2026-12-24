import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAccess } from '../../context/AuthContext';
import { invoiceListOrigin, invoicePickerOptions } from '../../data/workspaceNavigation';
import { useAr } from '../../utils/useAr';

export default function InvoicePickerHeading({ picking, children }) {
  const { L } = useAr();
  const loc = useLocation();
  const access = useAccess();
  const pathname = invoiceListOrigin(loc, access.can)?.path || loc.pathname;
  const options = invoicePickerOptions(access, L);
  const status = L('حالة التحصيل', 'Collection status');
  return (
    <div className="il-picker-heading">
      <h1 className="page-title">{L('قائمة الفواتير', 'Invoice list')}</h1>
      <div className="page-sub">{children}</div>
      <div className="il-picker-status">
        <span>{status}</span>
        <nav aria-label={status}>
          {options.map(option => option.path === pathname.replace(/\/$/, '')
            ? <span key={option.path} aria-current="page">{option.label}</span>
            : <Link key={option.path} to={picking ? option.to : option.path}>{option.label}</Link>)}
        </nav>
      </div>
    </div>
  );
}
