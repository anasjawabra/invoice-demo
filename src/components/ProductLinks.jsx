import React from 'react';
import { Link } from 'react-router-dom';
import { useAccess } from '../context/AuthContext';
import { useAr } from '../utils/useAr';
import { useAsync } from '../utils/useAsync';
import { get } from '../api/client';
import { DATA_MODULES } from '../data/accessModel';
import { PRODUCT_CATALOG } from '../data/productCatalog';

// Only products with a real detail view belong here. The Furas exports
// require a separate server-side availability and geographic scope check.
export default function ProductLinks() {
  const { can } = useAccess();
  const { L, lang } = useAr();
  const ownsContracts = can('contracts') && can('data_sources');
  const { data, loading, error } = useAsync(signal => ownsContracts ? get('/furas/status', { signal }) : Promise.resolve(null), [ownsContracts]);
  if (!can('data_sources') || !DATA_MODULES.some(can)) return null;
  const products = PRODUCT_CATALOG.filter(p => p.filter && (p.id !== 'foras' || ownsContracts));
  const title = L('تفاصيل المنتجات', 'Product details');
  return (
    <nav className="iim-product-links" aria-label={title}>
      <strong>{title}</strong>
      <div>{products.map(p => {
        if (p.id === 'foras' && (loading || error || !data?.available)) {
          return <span key={p.id} role="status">{loading
            ? L('جار التحقق من فرص…', 'Checking Furas…')
            : L('تصديرات فرص غير متاحة', 'Furas exports unavailable')}</span>;
        }
        return <Link key={p.id} to={'/products/' + p.id}>{p.name[lang]}</Link>;
      })}</div>
    </nav>
  );
}
