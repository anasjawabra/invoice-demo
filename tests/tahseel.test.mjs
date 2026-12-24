import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TahseelQuality from '../src/components/revenue/TahseelQuality.jsx';
import { spawnSync } from 'node:child_process';
import { mapTahseel } from '../server/tahseel.js';
import { SOURCE_ROUTES } from '../server/tahseelEvidence.js';
import { tahseelStore } from '../server/tahseelStore.js';
import { resolveGeography, FBC_ENTITIES } from '../server/tahseelGeography.js';
import { MUNICIPALITY_REFS } from '../server/tahseelMunicipalities.js';
import { municipalityOfRow } from '../server/iimRow.js';
import { municipalityByRef } from '../src/data/amanahHierarchy.js';
import { snapshot, series, lookupRef, makeCtx, bridge } from '../server/engine.js';
import { list, exportChunks } from '../server/lists.js';
import { detail } from '../server/materialize.js';
import { sourcesReport } from '../server/sourcesReport.js';
import { meta,quality } from '../server/misc.js';
import { nonCollectionAnalysis } from '../server/noncollection.js';
import { currentStore } from '../server/store.js';
import { mkdtempSync,writeFileSync,unlinkSync,rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cutoff = '2026-02-28';
const a = { 'Bill Number':'000123', 'Account Id':'000456', 'Sadad Biller Id':'177', 'Creation Date':'2026-01-20',
  'Beneficiary Government Entity':'019004000000000000','Gfs Code':'11452104', 'Bill Amount':'100.25',
  'Revenue Amount':'100.25','Payment State':'RECON','Payment Date':'2026-01-31','Collected Amount':'100.25',
  'Reconciliation Date':'2026-02-01','Payment Channel':'MOBILE','Bill Cancelation Date':'2036-01-20' };
const pack = (rows,sources={}) => ({version:'v1-test',TAHSEEL:rows,sources});
const mapped = (rows,sources) => mapTahseel(pack(rows,sources));
const store = (rows,sources) => tahseelStore(pack(rows,sources),cutoff);
const feb = {cfg:{cutoff},scope:{from:'2026-02-01',to:cutoff}};
const jan = {cfg:{cutoff:'2026-01-31'},scope:{from:'2026-01-01',to:'2026-01-31'}};
const all = {cfg:{cutoff},scope:{from:'2026-01-01',to:cutoff}};
// V1.4 uses the charge beneficiary for both issue and settlement, across billers.
{
  const geo = (v, extra = {}) => resolveGeography({beneficiary_government_entity:v, ...extra});
  const bill = (v, extra = {}) => ({...a, 'Beneficiary Government Entity':v, ...extra});
  const full = k => '019' + k + '000000000';
  const registered = {
    '003201':'MREF-005-017', '003708':'MREF-005-018',
    '008008':'MREF-008-028', '006102':'MREF-003-015'
  };
  assert.equal(Object.keys(MUNICIPALITY_REFS).length,267);
  assert.equal(new Set(Object.values(MUNICIPALITY_REFS)).size,267);
  for (const [key, ref] of Object.entries({...MUNICIPALITY_REFS, ...registered, '006708':'MREF-009-001'})) {
    const fbc = key === '006708' ? '017' : key.slice(0,3);
    const local = geo('019'+key);
    assert.equal(local.fbc,fbc,key);
    assert.equal(local.municipality,ref,key);
    assert.equal(municipalityByRef(ref).amanahKey,FBC_ENTITIES[fbc],key);
    if (key !== '008008') assert.equal(geo(full(key)).municipality,ref,key);
  }
  for (const fbc of Object.keys(FBC_ENTITIES)) {
    const group = geo(full(fbc+'000'));
    assert.equal(group.fbc,fbc);
    assert.equal(group.municipality,'');
    assert.equal(group.direct,false);
    if (fbc === '001') continue;
    const self = full(fbc+'001');
    assert.equal(geo(self).localStatus,'AMANAH SELF');
    assert.equal(geo(self).municipality,'');
    assert.equal(geo(self).direct,false);
    assert.equal(geo(self,{agency_id:self}).direct,true);
  }
  assert.equal(geo('019000000000000000').known,false);
  assert.equal(geo('069000000000000000').reportingKey,'019001000');
  assert.equal(geo('٠١٩-۰۰۴-١٠١-000-000-000').municipality,'MREF-001-001');
  assert.equal(geo('002401').municipality,'MREF-004-001');
  assert.equal(geo('019004101000000001').municipality,'');
  assert.equal(geo('101').known,false);
  assert.equal(geo('003708').baladyaKey,'');
  assert.equal(geo('011708').municipality,'MREF-011-013');
  assert.equal(geo('006102').localStatus,'HISTORICAL');
  const safra = mapped([bill('',{verified_baladya_key:'008008'})]).issues[0].lines[0];
  assert.equal(safra.municipality,registered['008008']);
  assert.equal(safra.owner,'');
  assert.equal(geo(full('008008')).sourceOwner,full('008008'));
  assert.equal(geo('',{baladya_key:'008008'}).known,false);
  assert.equal(geo('777013000000000000',{verified_baladya_key:'008008'}).ministry,false);
  assert.equal(geo(full('004000'),{municipality_ref_id:'MREF-001-001'}).municipality,'MREF-001-001');
  const conflict = store([bill(full('004101'),{municipality_ref_id:'MREF-002-001'})]);
  assert.equal(municipalityOfRow(conflict,0).municipalityStatus,'conflict');
  assert.equal(snapshot(conflict,all).totals.gross,100.25);
  assert.equal(municipalityOfRow(store([a],{ENT_REVENUES:[{account_no:'000456',baladya_key:'004101'}]}),0).municipalityRefId,null);

  const arraya = store([bill(full('006708')),bill(full('017706'),{'Bill Number':'222','Sadad Biller Id':'010'})]);
  const alias = municipalityOfRow(arraya,0);
  assert.equal(alias.municipalitySourceValue,full('006708'));
  assert.equal(alias.municipalitySourceSystem,'NCGR Tahseel');
  assert.equal(arraya.fixtures.get(0).lineItems[0].owner,full('017706'));
  assert.equal(alias.municipalityKey,'Al-Ahsa Amanah|MREF-009-001');
  assert.equal(snapshot(arraya,feb).receivedInPeriod.byMunicipality[alias.municipalityKey],200.5);
  assert.equal(snapshot(arraya,all).totals.count,2);
  const historic = store([bill(full('006102'),{'Creation Date':'1998-01-20'})]);
  assert.equal(snapshot(historic,feb).receivedInPeriod.byMunicipality['Eastern Province Amanah|MREF-003-015'],100.25);
  assert.equal(municipalityOfRow(store([bill(full('018001'))]),0).municipalityKey,'Hafr Al-Batin Amanah|NOT_SPECIFIED');

  const split = store([bill(full('004101'),{'Revenue Amount':40}),bill(full('004201'),{'Revenue Amount':60.25})]);
  const unsplit = store([a]);
  for (const period of [jan,feb,all]) {
    const before = snapshot(unsplit,period), after = snapshot(split,period);
    for (const field of ['count','gross','net','collected','outstanding','paidPending','paymentReview','exclusions']) {
      assert.equal(after.totals[field],before.totals[field],field);
    }
    assert.equal(after.receivedInPeriod.total,before.receivedInPeriod.total);
    assert.ok(after.equation.ok);
  }
  const amanah = 'Riyadh Amanah', muni = amanah+'|MREF-001-001';
  const restricted = {...all,access:{all:false,nonMunicipal:false,grants:[{amanah,municipalities:['MREF-001-001'],direct:false,notSpecified:false}]}};
  assert.equal(snapshot(split,{...all,scope:{...all.scope,amanah,muni}}).totals.gross,40);
  assert.equal(snapshot(split,feb).receivedInPeriod.byMunicipality[muni],40);
  assert.equal(snapshot(split,restricted).totals.collected,40);
  assert.equal(list(split,restricted).total,1);
  assert.equal(snapshot(conflict,restricted).totals.gross,0);
}
const lines = [
  {...a,'Revenue Amount':'30.00'},
  {...a,'Revenue Amount':'30.00'},
  {...a,'Revenue Amount':'15','Gfs Code':'11411'},
  {...a,'Revenue Amount':'25.25','Beneficiary Government Entity':'777013000000000000'}
];
const sources = {
  FURAS:[{sadadnumber:'000456',contractid:'C1',installment_id:'P1'},{sadadnumber:'000456',contractid:'C1',installment_id:'P2'}],
  BALADY_BILLS:[{bill_number:'000123',license_number:'L1',customer_no:'private'}],
  INVOICES:[{invoice_number:'000456',invoice_value_sar:555},{invoice_number:'900000'}],
  ENT_REVENUES:[{account_no:'000123',request_id:'REQ',total_amount:777}],
  GFS_SETTLEMENTS:[{gfs_amount_sar:5000}]
};
const result = mapped(lines,sources);
assert.equal(result.issues.length,1);
assert.equal(result.issues[0].links.length,5);
assert.equal(result.issues[0].links.find(l=>l.source==='FURAS').matchedBy[0],'Account Id');
assert.equal(result.counts.INVOICES_UNMATCHED,1);
assert.equal(result.counts.INVOICES_AMOUNT_CONFLICT,1);
assert.equal(result.counts.AGGREGATE_ONLY,1);
assert.equal(result.controls[0].externalBilledH,2525);
assert.equal(result.controls[0].collectedOnBehalfH,2525);
assert.equal(result.controls[0].vatH,1500);
const st = store(lines,sources);
assert.equal(st.n,1);
const s = snapshot(st,jan);
assert.equal(s.totals.gross,60);
assert.equal(s.totals.count,1);
assert.equal(s.totals.outstanding,0);
assert.equal(s.totals.paidPending,60);
assert.equal(s.totals.collected,0);
assert.ok(s.equation.ok);
assert.equal(list(st,{...jan,filters:{state:'paid'}}).total,0);
assert.equal(list(st,{...jan,filters:{state:'uncollected'}}).total,0);
assert.equal(snapshot(st,feb).receivedInPeriod.total,60);
assert.equal(snapshot(st,feb).receivedInPeriod.byChannel.MOBILE,60);
assert.equal(snapshot(st,all).totals.paidPending,0);
assert.deepEqual(series(st,all).values,[0,60]);
const paid = {...feb, filters:{state:'paid'}};
assert.equal(list(st,paid).sums.collected,60);
assert.match([...exportChunks(st,paid)].join(''),/2026-02-01/);
for(const ref of ['000123','000456','REQ','C1','L1']) assert.equal(list(st,{...all,filters:{search:ref}}).total,1,ref);
const rec=detail(st,0,makeCtx(st,all)).rec;
assert.equal(rec.iim.settlementDate,'2026-02-01');
assert.equal(rec.iim.paidDate,'2026-01-31');
assert.equal(rec.lineItems.length,2);
assert.equal(rec.co,'C1');
assert.equal(rec.iim.requestNo,'REQ');
assert(!JSON.stringify(rec).includes('private'));
assert.equal(lookupRef(st,rec.id).indexes[0],0);
assert.equal(lookupRef(st,'000456').indexes[0],0);
assert.equal(meta(st,cutoff).demo,false);
assert.equal(quality(st,all).tahseelChecks.INVOICES_UNMATCHED,1);
assert.equal(sourcesReport(st,all).totals.ytd.gross,60);
assert.equal(bridge(st,all).unmatched.nationalAmount,0);
assert.doesNotThrow(()=>nonCollectionAnalysis(st,all));
const unpaid = {...a,'Collected Amount':0,'Payment Date':null,'Reconciliation Date':null,'Payment State':null,'Gfs Code':''};
const open = store([unpaid]);
assert.equal(snapshot(open,all).totals.outstanding,100.25);
assert.equal(snapshot(open,all).totals.overdueOutstanding,0);
assert.equal(list(open,all).rows[0].source,'other_revenue');
assert.equal(list(open,all).rows[0].dueDate,null);
const mixed = store([{...a,'Revenue Amount':40},{...a,'Revenue Amount':60.25,'Beneficiary Government Entity':'069000000000000000'}]);
const national=snapshot(mixed,all);
assert.equal(national.totals.count,1);
assert.equal(national.totals.gross,100.25);
assert.ok(national.equation.ok);
assert.equal(snapshot(mixed,{...all,scope:{...all.scope,amanah:'__HQ__'}}).totals.gross,60.25);
assert.equal(snapshot(mixed,{...all,access:{all:false,grants:[],nonMunicipal:false}}).totals.gross,0);
assert.equal(mapped([{...a,'Revenue Amount':null}]).rejects[0].reason,'ALLOCATION_REVIEW');
assert.equal(mapped([{...a,'Revenue Amount':null,verified_full_owner:'019004000000000000',ownership_evidence:'checked'}]).issues[0].fallback,true);
assert.equal(mapped([{...a,isdeleted:1}]).issues.length,0);
assert.equal(mapped([{...a,line_id:'l'},{...a,line_id:'l'}]).issues.length,1);
assert.equal(mapped([{...a,'Bill Amount':'1'},a]).rejects.length,1);
const twin = {...a,'Sadad Biller Id':'010','Bill Number':'000456','Account Id':'009999'};
const ambiguous = mapped([a,twin],{INVOICES:[{invoice_number:'000456'},{invoice_number:'000456',biller_key:'010'}]});
assert.equal(ambiguous.counts.INVOICES_AMBIGUOUS,1);
assert.equal(ambiguous.issues[1].links.length,1);
assert.equal(ambiguous.issues[0].links.length,0);
const chain = mapped([a],{NAQD:[{execution_number:'E'}],EXECUTED_AGAINST:[{efaa_violation_number:'V',execution_number:'E'}],
  VIOLATIONS_REPORT:[{payment_reference_number:'000123',efaa_violation_number:'V'}]});
assert.equal(chain.issues[0].links.length,3);
assert.equal(SOURCE_ROUTES.length,41);
for (const [table,name,field] of SOURCE_ROUTES) for(const value of ['000123','000456']) {
  const test=mapped([a],{[table]:[{[field]:value}]});
  assert.equal(test.issues[0].links[0]?.source,name,table);
}
const inTransit = {...a, 'Payment State':'PAID', 'Payment Date':null, 'Reconciliation Date':null};
const pending = tahseelStore({...pack([inTransit]), asOf:cutoff},cutoff);
assert.equal(snapshot(pending,all).totals.paidPending,100.25);
assert.equal(snapshot(pending,jan).totals.paymentReview,100.25);
assert.ok(snapshot(pending,jan).equation.ok);
const unclear = store([{...a,'Payment State':null,'Reconciliation Date':null}]);
assert.equal(snapshot(unclear,all).totals.gross,100.25);
assert.equal(snapshot(unclear,all).totals.paymentReview,100.25);
assert.equal(snapshot(unclear,all).totals.outstanding,0);
assert.ok(snapshot(unclear,all).equation.ok);
assert.equal(list(st,{...all,filters:{tahseelContract:'C1'}}).sums.gross,60);
const excel={...unpaid,'Creation Date':'12/31/99 1:05:03 PM'};
assert.equal(mapped([excel]).rejects.length,1);
assert.equal(mapTahseel({...pack([excel]),dateWindowStart:1950}).issues[0].issueDate,'1999-12-31');
const part = store([{...a,'Collected Amount':20,'Payment State':'PAID','Reconciliation Date':null}]);
assert.equal(snapshot(part,all).totals.paidPending,20);
assert.equal(snapshot(part,all).totals.outstanding,80.25);
assert.equal(list(part,paid).total,0);
const routed = mapped([a],{FURAS_CONTRACT:[{contractnumber:'C1',investorid:'I1'}],
  FURAS_INVESTOR:[{investorid:'I1',record_status:'active'}],FURAS:[{sadadnumber:'000456',contractid:'C1'}]});
assert.equal(routed.issues[0].links.length,3);
assert.ok(!JSON.stringify(routed.issues[0].links).includes('I1'));
const shared = mapped([a,twin],{BALADY_BILLS:[{bill_number:'000123',account_id:'009999'}]});
assert.equal(shared.counts.BALADY_BILLS_KEY_CONFLICT,1);
assert.equal(meta(mixed,cutoff).counts.invoicesTotal,1);
assert.equal(meta(mixed,cutoff).counts.lineItemsTotal,2);
assert.equal(list(store([{...unpaid,revenue_source:'investment'}]),all).rows[0].source,'other_revenue');
const noPaymentDay=store([{...a,'Payment Date':null,'Collection Date':'2026-01-30'}]);
assert.equal(snapshot(noPaymentDay,jan).totals.paymentReview,100.25);
assert.equal(snapshot(noPaymentDay,all).totals.collected,100.25);
assert.equal(snapshot(store([{...a,'Payment Date':'invalid'}]),all).totals.paymentReview,100.25);
assert.equal(mapped([a],{INVOICES:[{account_id:'000456',bill_number:'missing'}]}).counts.INVOICES_KEY_CONFLICT,1);
// Source controls count each active header once. External VAT belongs to VAT only.
const externalTax = {...a,'Bill Number':'tax','Gfs Code':'11411','Beneficiary Government Entity':'777013000000000000'};
const bad = {...a,'Bill Number':'bad','Revenue Amount':null};
const held = store([...lines,externalTax,bad,{...bad,'Bill Number':'bad2'}]);
const dq = quality(held,all).tahseelReconciliation;
assert.equal(dq.source.amountSar,401);
assert.equal(dq.included.amountSar,60);
assert.equal(dq.external.amountSar,25.25);
assert.equal(dq.vat.amountSar,115.25);
assert.equal(dq.rejected.amountSar,200.5);
assert.equal(dq.outOfScope.amountSar,0);
assert.equal(dq.reconciled,true);
assert.deepEqual(dq.byReason,[{reason:'ALLOCATION_REVIEW',count:2,amountSar:200.5,knownAmountSar:200.5,unknownCount:0}]);
assert.deepEqual(snapshot(held,all).quality.tahseelReconciliation,dq);
const restricted={...all,access:{all:false,grants:[],nonMunicipal:false}};
assert.equal(quality(held,restricted).tahseelReconciliation,undefined);
assert.equal(snapshot(held,restricted).quality.tahseelReconciliation,undefined);
const unknown=mapped([a,{...bad,'Bill Amount':'1,2'},bad]).reconciliation;
assert.equal(unknown.reconciled,false);
assert.equal(unknown.source.amountSar,null);
assert.equal(unknown.rejected.unknownCount,1);
assert.equal(unknown.byReason[0].amountSar,null);
const renderQuality=(report,ar=false)=>renderToStaticMarkup(createElement(TahseelQuality,{report,ar}));
assert.match(renderQuality(unknown),/amount unknown/i);
assert.match(renderQuality(unknown,true),/المبلغ غير معروف/);
assert.match(renderQuality(dq),/200\.50/);
assert.equal(mapped([a,{...a,'Bill Amount':20}]).reconciliation.rejected.amountSar,null);
assert.equal(mapped([{...bad,'Bill Number':null}]).reconciliation.rejected.amountSar,100.25);

for (const [rows,reason] of [
  [[{...a,payment_reference_number:'p1'},{...a,payment_reference_number:'p2'}],'MULTIPLE_PAYMENTS'],
  [[{...a,'Payment State':'REVERSED'}],'REVERSAL'],
  [[{...a,'Collected Amount':'-12.00'}],'REVERSAL'],
  [[a,a],'POSSIBLE_DUPLICATE_DELIVERY']
]) {
  const out=mapped(rows);
  assert.equal(out.issues.length,0);
  assert.equal(out.rejects[0].reason,reason);
  assert.equal(out.reconciliation.byReason[0].amountSar,100.25);
  assert.equal(out.reconciliation.reconciled,true);
}
assert.equal(mapped(lines).issues[0].lines.length,2);
const noCancelDate={...unpaid,'Bill State':'CANCELLED','Bill Cancelation Date':null};
const disputed=store([noCancelDate]);
const disputedSnap=snapshot(disputed,all);
assert.equal(disputedSnap.totals.gross,100.25);
assert.equal(disputedSnap.totals.paymentReview,100.25);
assert.equal(disputedSnap.totals.outstanding,0);
assert.equal(disputedSnap.totals.cancelled,0);
assert.ok(disputedSnap.equation.ok);
assert.equal(list(disputed,all).rows[0].cls,'cancellation_review');
assert.equal(detail(disputed,0,makeCtx(disputed,all)).rec.cancelled,null);
assert.equal(snapshot(store([{...a,'Bill State':'CANCELLED','Bill Cancelation Date':null}]),all).totals.collected,100.25);
assert.equal(snapshot(store([{...noCancelDate,'Bill Cancelation Date':'2026-02-05'}]),all).totals.cancelled,100.25);

const local=store([{...a,'Bill Number':'۰۰۰۱۲۳','Account Id':'٠٠٠٤٥٦','Sadad Biller Id':'١٧٧',
  'Bill Amount':'1,000.00','Revenue Amount':'١٬٠٠٠٫٠٠','Collected Amount':'۱,۰۰۰.۰۰',
  'Creation Date':'٢٠٢٦-٠١-٢٠','Beneficiary Government Entity':'٠١٩٠٠٤٠٠٠٠٠٠٠٠٠٠٠٠'}],
  {INVOICES:[{invoice_number:'۰۰۰۴۵۶'}]});
assert.equal(snapshot(local,all).totals.collected,1000);
assert.equal(list(local,{...all,filters:{search:'٠٠٠١٢٣'}}).total,1);
assert.equal(detail(local,0,makeCtx(local,all)).rec.tahseel.evidence.length,1);
const debt=snapshot(open,all);
assert.equal(debt.stock.dueUnknown,100.25);
assert.equal(debt.stock.overdue+debt.stock.notYetDue,0);
assert.equal(debt.stock.aging.find(b=>b.key==='unknown').amount,100.25);
assert.equal(debt.stock.agingPlanning.find(b=>b.key==='unknown').amount,100.25);
assert.equal(debt.byDue.find(b=>b.key==='due_unknown').outstanding,100.25);
assert.equal(list(open,all).rows[0].payStatus,'due_unknown');
assert.equal(list(open,{...all,filters:{age:'0'}}).total,0);
assert.equal(list(open,{...all,filters:{age:'unknown'}}).total,1);
assert.equal(nonCollectionAnalysis(open,all).standingBalance.overdue,0);
assert.equal(snapshot(store([{...unpaid,verified_due_date:'2026-03-01'}]),all).stock.notYetDue,100.25);

const runProjection = rows => spawnSync(process.execPath,['scripts/project-tahseel.mjs'],{
  input:rows.map(row=>JSON.stringify(row)).join('\n'),encoding:'utf8',windowsHide:true
});
const first = {...pack(lines,sources),partitionId:'P1'};
const second = {...pack([twin]),partitionId:'P2'};
const projected=runProjection([first,second]);
assert.equal(projected.status,0,projected.stderr);
const facts=projected.stdout.trim().split('\n').map(line=>JSON.parse(line));
assert.deepEqual(facts.map(r=>r.partitionId),['P1','P2']);
assert.equal(facts[0].issues[0].links.length,5);
assert.equal(facts[1].issues[0].links.length,0);
const wrongVersion=runProjection([first,{...second,version:'different'}]);
assert.equal(wrongVersion.status,1);
assert(!wrongVersion.stderr.includes('000456'));
const dir=mkdtempSync(join(tmpdir(),'iim-tahseel-'));
const path=join(dir,'feed.json');
try {
  process.env.IIM_INVOICE_SOURCE='tahseel';
  delete process.env.IIM_TAHSEEL_FILE;
  assert.throws(()=>currentStore(),/Missing/);
  writeFileSync(path,JSON.stringify(pack(lines,sources)));
  process.env.IIM_TAHSEEL_FILE=path;
  assert.equal(currentStore().n,1);
  assert.equal(currentStore().meta.version,'v1-test');
} finally {
  delete process.env.IIM_INVOICE_SOURCE;
  delete process.env.IIM_TAHSEEL_FILE;
  unlinkSync(path); rmdirSync(dir);
}
console.log('Tahseel V1 passed: 41 source routes x both keys, scopes, receipts, analytics, export and controlled switch.');
