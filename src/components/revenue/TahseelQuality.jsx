import React from 'react';

const reasons = {
  HEADER_CONFLICT:['Invalid or conflicting header','بيانات الفاتورة ناقصة أو متعارضة'],
  MISSING_KEY:['Missing invoice key','بيانات التعريف ناقصة'],
  EVENT_CONFLICT:['Conflicting event dates','تعارض تواريخ الحركات'],
  ALLOCATION_REVIEW:['Allocation needs review','توزيع حصص الجهات يحتاج إلى مراجعة'],
  VAT_REVIEW:['VAT needs review','الضريبة تحتاج إلى مراجعة'],
  MULTIPLE_PAYMENTS:['Multiple payments','دفعات متعددة'],
  REVERSAL:['Reversal or refund','عكس عملية أو استرداد'],
  POSSIBLE_DUPLICATE_DELIVERY:['Possible redelivery','احتمال تكرار إرسال البيانات']
};

export default function TahseelQuality({report:r, ar}) {
  if (!r) return null;
  const label = (en,arabic) => ar ? arabic : en;
  const money = new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const amount = b => b.amountSar != null ? money.format(b.amountSar) :
    <>{label('Amount unknown','المبلغ غير معروف')} <small>({b.unknownCount})</small>
      {b.count > b.unknownCount && <div>{label('Known subtotal','إجمالي المبالغ المعروفة')} <bdi>{money.format(b.knownAmountSar)}</bdi></div>}</>;
  const row = (name,b,key) => <tr key={key}><th scope="row">{name}</th><td>{b.count}</td><td>{amount(b)}</td></tr>;
  return <details className="card" data-testid="tahseel-quality">
    <summary>{label('Tahseel data quality','جودة بيانات تحصيل')} · {label('Rejected','المرفوض')} {r.rejected.count} · {amount(r.rejected)} {label('SAR','ريال')}</summary>
    <p>{label('Entire active snapshot before date and screen filters. Counts may overlap across shares. VAT is shown once, including external VAT.',
      'تشمل المطابقة جميع البيانات النشطة قبل تطبيق خيارات التصفية وتحديد الفترة. قد تظهر الفاتورة ضمن أكثر من حصة. تحتسب الضريبة مرة واحدة، بما فيها ضريبة الجهات الخارجية.')}</p>
    <div className="rp-tablewrap"><table>
      <thead><tr><th>{label('Allocation','التوزيع')}</th><th>{label('Count','العدد')}</th><th>{label('SAR','ريال')}</th></tr></thead>
      <tbody>
        {row(label('Source','المصدر'),r.source,'source')}
        {row(label('Ministry','الوزارة'),r.included,'included')}
        {row(label('External excluding VAT','الجهات الخارجية دون الضريبة'),r.external,'external')}
        {row(label('VAT','ضريبة القيمة المضافة'),r.vat,'vat')}
        {row(label('Other out of scope','خارج النطاق لأسباب أخرى'),r.outOfScope,'other')}
        {row(label('Rejected','المرفوض'),r.rejected,'rejected')}
      </tbody>
      {r.byReason.length>0 && <tbody>
        <tr><th colSpan={3}>{label('Reasons for rejection','أسباب الرفض')}</th></tr>
        {r.byReason.map(b=>row(reasons[b.reason]?.[ar?1:0] || b.reason,b,b.reason))}
      </tbody>}
    </table></div>
    <p>{r.reconciled ? label('Totals reconcile','المبالغ متطابقة') :
      !r.complete ? label('Reconciliation incomplete. Some amounts are unknown.','المطابقة غير مكتملة لوجود مبالغ غير معروفة.') :
      label('Difference in SAR','الفرق بالريال') + ' ' + money.format(r.knownDifferenceSar)}</p>
  </details>;
}
