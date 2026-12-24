// Reconcile active issue headers once, before period filters, collection or cancellation.
// Each bucket carries a known subtotal even when the full amount is indeterminate.
function bucket() {
  return {count:0, knownH:0, unknownCount:0};
}
function add(b,h) {
  b.count++;
  if (h == null) b.unknownCount++;
  else {
    b.knownH += h;
    if (!Number.isSafeInteger(b.knownH)) throw new Error('Tahseel control exceeds exact integer range');
  }
}
function report({count,knownH,unknownCount}) {
  return {count, amountSar:unknownCount ? null : knownH/100, knownAmountSar:knownH/100, unknownCount};
}

export function intakeControl() {
  const source=bucket(), included=bucket(), external=bucket(), vat=bucket(), outOfScope=bucket(), rejected=bucket();
  const reasons=new Map();
  return {
    header(h) { add(source,h); },
    accept(lines) {
      let ownerH=0, taxH=0, outsideH=0, otherH=0;
      for (const line of lines) {
        if (line.vat) taxH+=line.h; // also includes VAT payable to an external entity
        else if (line.scope==='external') outsideH+=line.h;
        else if (line.scope==='ministry') ownerH+=line.h;
        else otherH+=line.h;
      }
      if (ownerH) add(included,ownerH);
      if (outsideH) add(external,outsideH);
      if (taxH) add(vat,taxH);
      if (otherH) add(outOfScope,otherH);
    },
    finish(rejects) {
      for (const {reason,gross} of rejects) {
        if (!reasons.has(reason)) reasons.set(reason,bucket());
        add(rejected,gross);
        add(reasons.get(reason),gross);
      }
      const diff=source.knownH-included.knownH-external.knownH-vat.knownH-outOfScope.knownH-rejected.knownH;
      const complete=source.unknownCount===0;
      return {
        scope:'active_snapshot', source:report(source), included:report(included),
        external:report(external), vat:report(vat), outOfScope:report(outOfScope), rejected:report(rejected),
        byReason:Array.from(reasons,([reason,b])=>({reason,...report(b)})),
        knownDifferenceSar:diff/100, complete, reconciled:complete && diff===0
      };
    }
  };
}
