// The adapter consumes a CURRENT, complete partition. The publisher resolves revisions
// and tombstones upstream. Never use a legacy amount or invoice to fill a financial gap.
import { intakeControl } from './tahseelQuality.js';
import { amount, attachEvidence, clean, day, id } from './tahseelEvidence.js';

const housing = '069000000000000000';
const truth = v => ['1', 'true', 'yes'].includes(String(v).toLowerCase());
const state = v => id(v).toUpperCase();
const unique = values => [...new Set(values.filter(Boolean))];
const one = values => unique(values).length === 1 ? unique(values)[0] : '';
const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);
const code = v => id(v).replace(/^(\d{3})-(\d{3})-(\d{3})-(\d{3})-(\d{3})-(\d{3})$/, '$1$2$3$4$5$6');

function charge(row) {
  const owner = code(row.beneficiary_government_entity);
  const isHousing = owner === housing;
  const ministry = isHousing || owner.startsWith('019');
  const fbc = isHousing ? '001' : owner.slice(3, 6);
  const known = /^\d{18}$/.test(owner) && !/^0+$/.test(owner) &&
    (!ministry || (Number(fbc) >= 1 && Number(fbc) <= 18));
  const gfs = id(row.gfs_code);
  return {
    owner, isHousing, gfs, name: id(row.gfs_code_description), h: amount(row.revenue_amount),
    fbc: ministry && known ? fbc : '', vat: gfs === '11411',
    scope: !known ? 'unresolved' : !ministry ? 'external' : gfs === '11411' ? 'vat' : 'ministry',
    allocated: amount(row.allocated_paid_sar), municipality: id(row.municipality_ref_id),
    item: id(row.item_key), source: id(row.revenue_source)
  };
}

function header(row, sadadField, windowStart) {
  const asDay = value => day(value,windowStart);
  const number = id(row.bill_number), biller = id(row.sadad_biller_id);
  const issueId = id(row.issue_id), issueDate = asDay(row.creation_date);
  const sadad = id(row.sadad_reference) || id(row[sadadField]);
  const gross = amount(row.bill_amount,true);
  const paid = amount(row.collected_amount === '' ? 0 : row.collected_amount ?? 0);
  const paymentState = state(row.payment_state);
  const settlement = asDay(row.reconciliation_date);
  const payerDay = asDay(row.payment_date);
  const invalidPaymentDate = (!!row.payment_date && !payerDay) || (!!row.reconciliation_date && !settlement);
  const cancel = truth(row.cancelled_confirmed) || ['CANCELLED','CANCELED'].includes(state(row.bill_state_description_en)) ||
    ['CANCELLED','CANCELED'].includes(state(row.bill_state));
  return {
    number, biller, issueId, issueDate, sadad, gross, paid, paymentState, settlement, payerDay, invalidPaymentDate,
    agency: id(row.agency_id), account: id(row.account_id), cycle: id(row.bill_cycle),
    subscription: id(row.subscription_number), sadadNumber: id(row.sadad_number),
    channel: id(row.payment_channel), method: id(row.payment_method),
    paymentRef: id(row.payment_reference_number), reconState: state(row.reconciliation_state),
    billState: id(row.bill_state), cancel, cancellation: asDay(row.bill_cancelation_date),
    fallbackOwner: code(row.verified_full_owner), evidence: id(row.ownership_evidence),
    due: asDay(row.verified_due_date)
  };
}

function resolveIssue(issue, count) {
  const { gross, paid, settlement, payerDay, paymentState, cancel, cancellation, issueDate } = issue;
  if (issue.reversal) return 'REVERSAL';
  if (issue.multiplePayments) return 'MULTIPLE_PAYMENTS';
  if (issue.conflict || gross == null || gross <= 0 || !issueDate) return 'HEADER_CONFLICT';
  if (cancel && !cancellation) {
    issue.cancel = false;
    issue.cancellationReview = true;
    count('CANCELLATION_DATE_MISSING');
  } else if (cancel && cancellation < issueDate) return 'EVENT_CONFLICT';
  // Uncertain payment evidence must not erase a verified issuance or manufacture a debt.
  let review = issue.invalidPaymentDate || paid == null || paid > gross || (payerDay && payerDay < issueDate) ||
    (settlement && (settlement < issueDate || (payerDay && settlement < payerDay))) ||
    (paid && (!['PAID','RECON','RECONCILED','SETTLED'].includes(paymentState) ||
      ['FAILED','REJECTED','REVERSED'].includes(issue.reconState))) ||
    (!paid && (settlement || ['RECON','PAID','SETTLED','RECONCILED'].includes(paymentState)));
  if (paid && !payerDay && !settlement) {
    if (paymentState !== 'PAID' || !issue.observed || issue.observed < issueDate) review = true;
    else count('PENDING_DATE_UNKNOWN');
  }
  if (paymentState === 'RECON' && !settlement) count('MISSING_RECONCILIATION_DATE');
  let lines = issue.lines;
  const balanced = lines.every(l => l.h != null && l.scope !== 'unresolved') && sum(lines,'h') === gross;
  if (!balanced && lines.every(l => l.h != null) && sum(lines,'h') > gross && issue.repeatedDetail)
    return 'POSSIBLE_DUPLICATE_DELIVERY';
  if (!balanced) {
    // A fallback replaces the entire allocation. Never add it alongside partial details.
    const l = charge({ beneficiary_government_entity: issue.fallbackOwner });
    if (!issue.evidence || l.scope !== 'ministry' || lines.some(r => r.scope === 'external')) return 'ALLOCATION_REVIEW';
    const vat = lines.filter(r => r.vat);
    if (vat.some(r => r.h == null) || sum(vat, 'h') > gross) return 'VAT_REVIEW';
    l.h = gross - sum(vat, 'h');
    lines = [...vat, l];
    issue.fallback = true;
    count('HEADER_FALLBACK');
  }
  if (paid && paid !== gross && lines.length > 1 && (lines.some(l => l.allocated == null || l.allocated > l.h) ||
    sum(lines,'allocated') !== paid)) {
    count('PARTIAL_ALLOCATION_REVIEW');
    review = true;
  }
  if (review) {
    count('PAYMENT_REVIEW');
    issue.paymentReview = true;
    issue.settlement = null;
  }
  for (const l of lines) {
    l.paid = review || !paid ? 0 : paid === gross ? l.h : lines.length === 1 ? paid : l.allocated;
    if (l.scope === 'ministry' && !l.gfs) count('MISSING_GFS');
  }
  issue.lines = lines;
  return null;
}

export function mapTahseel(batch) {
  if (!Array.isArray(batch.TAHSEEL) || !batch.version) throw new Error('A versioned TAHSEEL snapshot is required');
  const field = batch.sadadField || 'sadad_reference';
  if (!['sadad_reference','account_id','bill_number','subscription_number','account_number','sadad_number'].includes(field))
    throw new Error('Invalid SADAD field');
  const counts = Object.create(null);
  const count = (key,n=1) => { counts[key] = (counts[key] || 0) + n; };
  const groups = new Map(), rejects = [], control = intakeControl();
  let rowNo = 0;
  for (const source of batch.TAHSEEL) {
    rowNo++;
    const row = clean(source);
    if (truth(row.isdeleted ?? row.is_deleted)) { count('DELETED'); continue; }
    const head = header(row, field, batch.dateWindowStart);
    if (!head.number || !head.biller) {
      control.header(head.gross);
      count('MISSING_KEY'); rejects.push({ rowNo, reason:'MISSING_KEY', gross:head.gross }); continue;
    }
    const key = JSON.stringify([head.biller, head.number, head.issueId]);
    const fingerprint = JSON.stringify(head);
    if (!groups.has(key)) groups.set(key, { ...head, key, fingerprint, lines: [], links: [], seen: new Map() });
    const issue = groups.get(key);
    const line = charge(row);
    if (issue.fingerprint !== fingerprint) issue.conflict = true;
    // A contradictory invoice total has no authoritative value. Never pick the first.
    if (head.gross !== issue.gross) issue.gross = null;
    if ([head.paymentState,head.reconState,state(row.bill_state),state(row.event_type)].some(
      s => ['REVERSED','REVERSAL','REFUND','REFUNDED','CHARGEBACK'].includes(s)) ||
      [head.gross,amount(row.collected_amount,true),amount(row.revenue_amount,true)].some(v => v < 0))
      issue.reversal = true;
    if ((head.paymentRef && issue.paymentRef && head.paymentRef !== issue.paymentRef) ||
        (head.paid && issue.paid && ((head.payerDay && issue.payerDay && head.payerDay !== issue.payerDay) ||
          (head.settlement && issue.settlement && head.settlement !== issue.settlement))))
      issue.multiplePayments = true;
    // An explicit verified line ID permits replay. Equal values or GFS codes do not.
    const lineId = id(row.line_id);
    if (lineId && issue.seen.has(lineId)) {
      if (issue.seen.get(lineId) !== JSON.stringify(line)) issue.conflict = true;
      else count('REPLAY');
      continue;
    }
    if (lineId) issue.seen.set(lineId, JSON.stringify(line));
    else {
      // Keep every row. A repeat is only a warning when the invoice overflows.
      const detail = JSON.stringify(line);
      issue.unkeyed ||= new Set();
      if (issue.unkeyed.has(detail)) issue.repeatedDetail = true;
      issue.unkeyed.add(detail);
    }
    issue.lines.push(line);
  }
  // Keep rejected candidates in the index so a rejected twin cannot make a match unique.
  attachEvidence(groups.values(), batch.sources || {}, count, batch.dateWindowStart);
  const issues = [], controls = [];
  for (const issue of groups.values()) {
    control.header(issue.gross);
    delete issue.unkeyed;
    delete issue.seen;
    delete issue.fingerprint;
    issue.observed = day(batch.asOf);
    const reason = resolveIssue(issue, count);
    if (reason) {
      count(reason);
      rejects.push({ key: issue.key, reason, gross: issue.gross });
      continue;
    }
    control.accept(issue.lines);
    const external = issue.lines.filter(l => l.scope === 'external');
    const vat = issue.lines.filter(l => l.vat);
    if (external.length || vat.length) controls.push({
      issueDate: issue.issueDate, settlement: issue.settlement,
      externalBilledH: sum(external, 'h'), collectedOnBehalfH: issue.settlement ? sum(external, 'paid') : 0,
      vatH: sum(vat,'h'), externalVatH: sum(external.filter(l => l.vat),'h')
    });
    issue.lines = issue.lines.filter(l => l.scope === 'ministry' && l.h > 0);
    if (!issue.lines.length) { count('OUT_OF_SCOPE'); continue; }
    const links = issue.links;
    issue.contract = one(links.filter(l => l.source.startsWith('FURAS')).map(l => l.contractnumber || l.contractid));
    const dueDays = unique(links.filter(l => ['RIYADH_VIOLATIONS','SHAMEL'].includes(l.source)).map(l => day(l.due_date,batch.dateWindowStart)));
    if (!issue.due && dueDays.length === 1) issue.due = dueDays[0];
    else if (dueDays.length > 1) count('DUE_DATE_CONFLICT');
    issue.request = one(links.map(l => l.request_id));
    issue.application = one(links.map(l => l.application_name));
    issue.service = one(links.map(l => l.service_name));
    issues.push(issue);
  }
  return { version: String(batch.version), issues, controls, counts, rejects, reconciliation:control.finish(rejects) };
}
