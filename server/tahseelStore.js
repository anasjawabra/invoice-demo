// Local server projection over the same versioned facts as the partition mapper.
// A geographic share has its own address. Never put a sibling owner's data on it.
import { readFileSync } from 'node:fs';
import { Store } from './world.js';
import { appendRecord } from './fixtures.js';
import { LEDGER_ENTITIES as ENTITIES, ENTITY_INDEX, ITEM_INDEX, ITEMS, SOURCE_INDEX, dayNum } from '../src/data/catalog.js';
import { GFS_OF_ITEM, classify, MAIN } from '../src/data/iim.js';
import { codeOfRef, MCODE } from '../src/data/municipalityModel.js';
import { mapTahseel } from './tahseel.js';
import { FBC_ENTITIES } from './tahseelGeography.js';

export { FBC_ENTITIES };

function classifyLine(line, biller) {
  if (!line.gfs) return {source:'other_revenue',item:'misc_revenue'};
  // Only a Tahseel GFS or validated crosswalk may assign a financial category.
  const found = Object.keys(GFS_OF_ITEM).find(k => GFS_OF_ITEM[k] === line.gfs &&
    (line.gfs !== '11100-11105' || (biller === '177') === (k === 'ad_boards')));
  const item = ITEMS[ITEM_INDEX[line.item || found]];
  const cls = classify(line.gfs, biller === '177' ? 'central' : 'internal').main;
  const byClass = { [MAIN.penalties]: 'fines', [MAIN.investment]: 'investment',
    [MAIN.accommodation]: 'accommodation', [MAIN.tobacco]: 'tobacco', [MAIN.municipal]: 'municipal_fees' };
  const source = Object.hasOwn(SOURCE_INDEX, line.source) ? line.source :
    item?.source || byClass[cls] || 'other_revenue';
  return { source, item: item?.key || 'misc_revenue' };
}

function sharesOf(issue) {
  const groups = new Map();
  for (const line of issue.lines) {
    const { source, item } = classifyLine(line, issue.biller);
    // A self record, a group total and a conflicting charge have different access scopes.
    const local = line.direct ? 'DIRECT' : line.municipality ||
      (line.localStatus === 'PARENT ONLY' || line.localStatus === 'DIWAN' ? '' : line.localStatus);
    const key = JSON.stringify([line.fbc, local, source]);
    if (!groups.has(key)) groups.set(key, { key, source, item, fbc: line.fbc, municipality: line.municipality, localStatus: line.localStatus, lines: [] });
    groups.get(key).lines.push(line);
  }
  return groups.values();
}

function toRecord(issue, share, version) {
  const { number, biller, sadad, issueDate, channel, payerDay, settlement, contract, due } = issue;
  const { fbc, source, lines, municipality } = share;
  const entity = ENTITIES[ENTITY_INDEX[FBC_ENTITIES[fbc]]];
  const grossAmount = lines.reduce((n,l) => n + l.h, 0) / 100;
  const paid = lines.reduce((n,l) => n + l.paid, 0) / 100;
  const codes = [...new Set(lines.map(l => l.gfs))];
  const id = 'th1-' + Buffer.from(JSON.stringify([issue.key, share.key])).toString('base64url');
  const payment = paid ? { amount: paid, date: payerDay, observed:issue.observed, channel, method: issue.method, reconciliationDate: settlement } : null;
  const lineItems = lines.map((l,i) => ({ no:i+1, name: l.name || l.gfs || 'Other Revenue', gfs: l.gfs || null,
    sourceOwner:l.sourceOwner, sourceKey:l.sourceKey, reportingKey:l.reportingKey, baladyaKey:l.baladyaKey,
    localStatus:l.localStatus, municipalityRefId:l.municipality || null, mappingVersion:l.mappingVersion,
    ...(l.localStatus === 'CONFLICT' ? {suppliedRef:l.suppliedRef, suppliedFinanceKey:l.suppliedFinanceKey} : {}),
    owner:l.owner, fbc, housing:l.isHousing, amount:l.h/100, paid:l.paid/100 }));
  const uniqueGfs = codes.length === 1 ? codes[0] : '';
  const title = codes.length > 1 ? { ar: 'عدة بنود', en: 'Multiple charges' } :
    !uniqueGfs || source === 'other_revenue' ? { ar:'إيرادات أخرى', en:'Other Revenue' } :
    { ar:lines[0].name || uniqueGfs, en: lines[0].name || uniqueGfs };
  return {
    id, invoiceNo:number, billerId:biller, sadadNo:sadad, subscriptionNo:issue.subscription,
    entity:'', entityAr:'', entityEn:'', amanah:entity.ar, amanahAr:entity.ar, amanahEn:entity.en,
    scopeType:biller === '177' ? 'central' : 'internal', sourcePlatform:issue.application || 'Tahseel',
    revenueSource:source, revenueItem:{ key:share.item, ...title }, gfsCode:uniqueGfs,
    issueDate, dueDate:due, grossAmount, currency:'SAR', vatAmount:0, vatKnown:true, lineItems,
    payments:payment && payerDay ? [payment] : [], adjustments:[], adjustmentTotal:0,
    statusRawTahseel:issue.billState, sourceStatus:issue.billState, workflowStatus:'normal',
    cancelled:issue.cancel ? {date:issue.cancellation,source:'Tahseel'} : null,
    co:contract || null, contract:{required:source === 'investment',status:contract?'linked':'not_applicable',ref:contract || null},
    enforcementLinks:[], exclusions:[], missingFields:[], amountCheck:{status:issue.fallback?'not_checkable':'consistent',
      basis:'ministry_share',headerAmount:grossAmount,lineTotal:grossAmount,difference:0},
    provenance:{kind:'tahseel', system:'NCGR Tahseel',version,ref:id},
    tahseel:{ issueKey:issue.key, accountId:issue.account, paymentReview:!!issue.paymentReview, cancellationReview:!!issue.cancellationReview, fbc, municipality, localStatus:share.localStatus, agency:issue.agency, payment, request:issue.request, service:issue.service,
      fallback:!!issue.fallback, evidence:issue.links, sadadNumber:issue.sadadNumber, paymentState:issue.paymentState }
  };
}

function index(map, key, i) {
  if (!key) return;
  if (!map.has(key)) map.set(key, []);
  const items = map.get(key);
  if (items.at(-1) !== i) items.push(i);
}

export function tahseelStore(batch, today) {
  const { issues, version, counts, controls, rejects, reconciliation } = mapTahseel(batch);
  const st = new Store(Math.max(16, issues.length));
  const byRef = new Map(), search = new Map(), sadad = new Map();
  st.tahseel = { byRef, search, sadad, counts, controls, rejects, reconciliation, contracts:new Map() };
  st.meta = { today, version, size:'tahseel', primarySource:'TAHSEEL', generatedFrom:null };
  for (const issue of issues) {
    for (const share of sharesOf(issue)) {
      const rec = toRecord(issue,share,version);
      const payment = rec.tahseel.payment;
      // The engine's payment columns contain *only* settled receipts. Payer dates
      // are kept separately on the record so a pending payment reduces debt once.
      const settled = payment?.reconciliationDate ? [{ ...payment, date:payment.reconciliationDate }] : [];
      const i = appendRecord(st, { ...rec, payments:settled }, {kind:'tahseel'});
      st.fixtures.set(i, rec);
      index(st.tahseel.contracts,issue.contract,i);
      if (share.municipality) st.mref[i] = codeOfRef(st.ent[i],share.municipality) ?? MCODE.UNMAPPED;
      else if (share.lines[0].direct) st.mref[i] = MCODE.DIRECT;
      else if (share.localStatus === 'CONFLICT') st.mref[i] = MCODE.CONFLICT;
      else if (share.localStatus === 'UNLISTED') st.mref[i] = MCODE.UNMAPPED;
      const date = issue.issueDate;
      if (!st.meta.generatedFrom || date < st.meta.generatedFrom) st.meta.generatedFrom = date;
      for (const ref of [issue.number,issue.account,issue.sadad,issue.sadad && issue.biller+'-'+issue.sadad]) index(byRef,ref,i);
      index(sadad,issue.sadad,i);
      for (const ref of [issue.number,issue.account,issue.sadad,issue.sadadNumber,issue.request,issue.contract,issue.subscription,
        ...share.lines.map(l=>l.gfs), ...issue.links.flatMap(l=>[l.request_id,l.license_number,l.contractnumber,l.contractid,l.violation_number,
          l.efaa_violation_number,l.execution_number,l.execution_request_number,l.claim_id,l.objection_number])]) index(search,ref,i);
    }
  }
  return st;
}

// One immutable snapshot per process. Publish a new version via a rolling restart.
// Only the server may select the path. Malformed snapshots cannot activate demo data.
let active;
export function configuredTahseel(file,today) {
  if (!active || active.file !== file || active.today !== today) {
    const batch = JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    active = { file, today, st:tahseelStore(batch,today) };
  }
  return active.st;
}

export function pendingAt(st,i,asOf) {
  const payment = st.fixtures.get(i).tahseel.payment;
  const evidenceDay = payment?.date || (!payment?.reconciliationDate && payment?.observed);
  return evidenceDay && dayNum(evidenceDay) <= asOf &&
    (!payment.reconciliationDate || dayNum(payment.reconciliationDate) > asOf) ? payment.amount : 0;
}
