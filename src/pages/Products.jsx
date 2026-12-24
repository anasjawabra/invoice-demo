import ProductLinks from '../components/ProductLinks';
import AppIcon from '../components/AppIcon';
import React, { useRef, useState, useEffect } from 'react';
import { useL } from '../utils/bi';
import { DATA_SOURCES, SOURCE_GROUPS, sourceAvailability } from '../data/dataSources';
import { useFurasAvailability } from '../context/FurasAvailabilityContext';

// مصادر البيانات — the directory of data sources. Read-only: one card per source (its services inside the card) and what its data will contain once integrated.
// Until an integration is connected, a click only shows the message below; there are no filters, figures, sample records or lists. Later, a click will open the source's own data list.
export default function Products() {
  const { L, B } = useL();
  const furas = useFurasAvailability();
  const availability = (id) => id === 'furas' ? furas.message : sourceAvailability(id);
  const [open, setOpen] = useState(null); const dlg = useRef(null);
  useEffect(() => { const d = dlg.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const src = DATA_SOURCES.find((s) => s.id === open);
  return (
    <div className="rv-page">
      <div className="page-head">
        <div>
          <h1 className="page-title">{L('Data Sources', 'مصادر البيانات')}</h1>
          <div className="page-sub">{L('Invoice sources and the supporting data that completes the invoice story.', 'مصادر الفواتير والبيانات المساندة التي تُكمل صورتها.')}</div>
        </div>
      </div>

      <ProductLinks />
      {SOURCE_GROUPS.map((group) => (
        <section key={group.kind} className={`ds-section ds-section--${group.kind}`} aria-labelledby={`ds-${group.kind}`}>
          <div className="ds-section__head">
            <h2 id={`ds-${group.kind}`}>{B(group.title)}</h2>
            {group.desc && <p>{B(group.desc)}</p>}
          </div>
          <ul className="ds-grid" aria-label={B(group.title)}>
            {DATA_SOURCES.filter((s) => s.kind === group.kind).map((s) => (
              <li key={s.id}>
                <button type="button" className="ds-card" onClick={() => setOpen(s.id)} aria-haspopup="dialog">
                  <span className="ds-card__icon" aria-hidden="true"><AppIcon name="data-sources" size={24} /></span>
                  <span className="ds-card__name">{B(s.name)}</span>
                  <span className="ds-card__desc">{B(s.desc)}</span>
                  {s.id === 'furas' && <span className="ds-card__availability">{B(availability(s.id))}</span>}
                  {s.services.length > 0 && <span className="ds-card__svc"><span className="ds-card__svc-h">{L('Services', 'الخدمات')}</span>{s.services.map((v) => <span key={v.en} className="ds-card__chip">{B(v)}</span>)}</span>}
                </button>
              </li>))}
          </ul>
        </section>
      ))}

      <dialog ref={dlg} className="ds-dialog" aria-labelledby="ds-dlg-title" onClose={() => setOpen(null)} onClick={(e) => { if (e.target === dlg.current) setOpen(null); }}>
        {src && (
          <div className="ds-dialog__body">
            <h2 id="ds-dlg-title" className="ds-dialog__title">{B(src.name)}</h2>
            <p className="ds-dialog__msg">{B(availability(src.id))}</p>
            <div className="ds-dialog__actions"><button type="button" className="btn btn-primary" autoFocus onClick={() => setOpen(null)}>{L('Close', 'إغلاق')}</button></div>
          </div>)}
      </dialog>
    </div>
  );
}
