import React, { useCallback, useId, useRef, useState } from 'react';
import { useI18n } from '../../context/I18nContext';
import { useRevenue } from '../../context/RevenueContext';
import { headerText } from './headerModel';
import { useDismiss } from './useHeaderHooks';
import SystemHeader from '../../finance/components/SystemHeader';

// The illustrative-data tag: small and quiet, the same wording and meaning as before; it opens the explanation (Esc / outside click closes).
function DemoBadge({ note, atStart = false }) {
  const { lang } = useI18n();
  const h = headerText(lang);
  const [open, setOpen] = useState(false);
  const root = useRef(null); const btn = useRef(null); const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, btn);
  return (
    <div className={`hd-demo${atStart ? ' hd-demo--start' : ''}`} ref={root}>
      <button type="button" ref={btn} className="hd-demo__btn" aria-expanded={open} aria-controls={open ? id : undefined} title={h.demoBadgeHelp} onClick={() => setOpen((v) => !v)}>{h.demoBadge}</button>
      {open && <div className="hd-demo__pop" id={id} role="note">{note}</div>}
    </div>
  );
}


export function DataDisclosure() {
  const { lang } = useI18n();
  const rev = useRevenue();
  const ar = lang !== 'en';
  const size = rev.meta?.size === 'compact' ? (ar ? ` (عينة مضغوطة: ${rev.meta.counts?.invoicesTotal ?? ''} فاتورة)` : ` (compact sample: ${rev.meta.counts?.invoicesTotal ?? ''} invoices)`) : '';
  const note = ar ? `بيانات اصطناعية وليست بيانات الوزارة الفعلية${size}. جميع التواريخ والأوقات بتوقيت الرياض.` : `Synthetic data, not the Ministry’s actual data${size}. All dates and times are in Riyadh time.`;
  return <DemoBadge note={note} />;
}

export default function AppHeader({ links, children }) {
  return <SystemHeader links={links}>{children}</SystemHeader>;
}
