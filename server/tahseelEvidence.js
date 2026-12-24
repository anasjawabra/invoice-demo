// A source row is evidence, never a payment or an additional bill.
// Use only a unique issue. Do not pick the first row for a repeated reference.
// Normalized columns are the V1 input contract. Map physical columns in the publisher.
// Each tuple is [staging name, alias, optional direct reference, optional bridge, allowed metadata].
export const SOURCE_ROUTES = [
  ['ads_revenues_temp_schema_invoices_df','INVOICES','invoice_number','','invoice_status invoice_value_sar collected_value_sar'],
  ['ads_revenues_schema_ent_revenues_df','ENT_REVENUES','account_no','','request_id business_ref_key application_name service_name expiration_date_key gfs_main_code baladya_key total_amount'],
  ['ads_revenues_temp_schema_shamel_df','SHAMEL','sadad_number','housing:sadad_number','request_number due_date city_classification execution_issue_status'],
  ['ads_revenues_temp_schema_not_collected_df','NOT_COLLECTED','invoice_number','','gfs_number report_date'],
  ['ads_revenues_temp_schema_riyadh_violations_df','RIYADH_VIOLATIONS','invoice_number','','violation_number due_date'],
  ['ads_revenues_temp_schema_executed_against_df','EXECUTED_AGAINST','invoice_number','efaa:efaa_violation_number','efaa_violation_number execution_number execution_status'],
  ['ads_violations_report_bs_violations_report_bv_df','VIOLATIONS_REPORT','payment_reference_number','','efaa_violation_number violation_number'],
  ['ads_furas_raw_tables_pr_momra_fw_imsfw_data_payment_df','FURAS','sadadnumber','','contractid contractnumber installment_id'],
  ['ads_furas_schema_payment_df','FURAS_PAYMENT','sadadnumber','installment:installment_id','contractid installment_id paymentduedate'],
  ['ads_furas_schema_contract_df','FURAS_CONTRACT','invoice_number','contract:contractnumber','contractnumber contract_status'],
  ['ads_sanad_schema_execution_claims_df','SANAD_CLAIMS','enforcement_number','','execution_request_number claim_id contract_number'],
  ['ads_tobacco_schema_invoices_df','TOBACCO_INVOICES','sadad_no','','facility_id invoice_type'],
  ['ads_accommodation_schema_invoices_df','ACCOMMODATION_INVOICES','sadad_no','','facility_id invoice_type'],
  ['ads_revenues_temp_schema_moj_checks_df','MOJ_CHECKS','invoice_number','subscription:invoice_number','check_status execution_number'],
  ['ads_revenues_schema_balady_bills_df','BALADY_BILLS','bill_number','','request_id service_name license_number'],
  ['ads_balady_building_license_vw_df','BALADY_BUILDING_LICENSE','invoice_number','','request_id license_number license_status'],
  ['ads_balady_commercial_license_vw_df','BALADY_COMMERCIAL_LICENSE','invoice_number','','request_id license_number license_status'],
  ['ads_balady_housing_dm_df','BALADY_HOUSING','invoice_number','','request_id service_name license_number'],
  ['ads_tobacco_schema_facilities_df','TOBACCO_FACILITIES','invoice_number','tobacco:facility_id','facility_id facility_type'],
  ['ads_accommodation_schema_facilities_df','ACCOMMODATION_FACILITIES','invoice_number','accommodation:facility_id','facility_id facility_type'],
  ['ads_white_lands_ds_038_idlelandinvoices_df','WHITE_LANDS_INVOICES','sadadnum','subscription:sadadnum','request_number invoice_status'],
  ['ads_white_lands_ds_037_idlelanddetails_df','WHITE_LANDS_DETAILS','invoice_number','deed:deed_number','deed_number land_status'],
  ['ads_white_lands_ds_039_idleland_violations_df','WHITE_LANDS_VIOLATIONS','invoice_number','','violation_number violation_status'],
  ['ads_white_lands_ds_040_idlelandobjections_df','WHITE_LANDS_OBJECTIONS','invoice_number','','objection_number objection_status'],
  ['ads_licenses_dataset_ds_014_construction_license_appli_622395c7','CONSTRUCTION_APPLICATIONS','invoice_number','','request_id application_status'],
  ['ads_licensing_inspection_compliance_bs_ryd_labour_hous_6ba31dda','RIYADH_LABOUR_HOUSING','invoice_number','','violation_number violation_status'],
  ['ads_revenues_temp_schema_transferable_df','TRANSFERABLE','invoice_number','efaa:efaa_violation_number','efaa_violation_number execution_status'],
  ['ads_revenues_temp_schema_not_completed_df','NOT_COMPLETED','invoice_number','efaa:efaa_violation_number','efaa_violation_number execution_status'],
  ['ads_licensing_inspection_compliance_bs_ds_003_objections_df','OBJECTIONS','sadadnumber','','objection_number objection_status'],
  ['ads_licensing_inspection_compliance_bs_ds_004_violations_df','VIOLATIONS','sadadnumber','','violation_number violation_status'],
  ['ads_licensing_inspection_compliance_bs_ds_012_visual_p_5b5f9b40','VISUAL_POLLUTION','sadadnumber','','violation_number violation_status'],
  ['ads_licensing_inspection_compliance_bs_ds_012_visual_p_2b1d226e','RIYADH_VISUAL_POLLUTION','sadadnumber','','violation_number violation_status'],
  ['ads_licensing_inspection_compliance_bs_ds_033_collecti_7acf7685','COLLECTIVE_HOUSING','sadadnumber','','violation_number violation_status'],
  ['ads_revenues_temp_schema_naqd_df','NAQD','invoice_number','execution:execution_number','execution_number payment_reference'],
  ['ads_sanad_schema_execution_tanfeeth_df','SANAD_TANFEETH','invoice_number','claim:claim_id','claim_id execution_request_number execution_status'],
  ['ads_sanad_schema_sanad_view_matched_df','SANAD_MATCHED','invoice_number','claim:claim_id','claim_id execution_request_number execution_status'],
  ['ads_revenues_temp_schema_riyadh_invoices_df','RIYADH_INVOICES','invoice_number','','invoice_status'],
  ['ads_furas_schema_investor_df','FURAS_INVESTOR','invoice_number','investor:investorid','record_status'],
  ['ads_furas_schema_contractmanagement_df','FURAS_CONTRACT_MANAGEMENT','sadadbillnumber','contract:contractnumber','contractnumber pyid pystatuswork'],
  ['ads_furas_schema_entitymanagement_df','FURAS_ENTITY_MANAGEMENT','sadadbillnumber','contract:contractnumber','contractnumber pyid'],
  ['ads_furas_schema_imsfw_work_df','FURAS_WORK','sadadbillnumber','contract:contractnumber','contractnumber pyid']
];
const routes = new Map(SOURCE_ROUTES.flatMap(r => [[r[0],r],[r[1].toLowerCase(),r]]));

export function normalizeNumber(value) {
  const text = value.trim().replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15))
    .replace(/٫/g,'.').replace(/٬/g,',');
  return /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text) ? text.replace(/,/g,'') : text;
}
export function clean(row) {
  return Object.fromEntries(Object.entries(row).map(([k,v]) => [k.trim().toLowerCase().replace(/\s+/g, '_'), typeof v === 'string' ? normalizeNumber(v) : v]));
}
export const id = value => typeof value === 'string' ? normalizeNumber(value) : Number.isSafeInteger(value) ? String(value) : '';
export function amount(value, signed = false) {
  if (value == null) return null;
  const match = /^(-?)(\d+)(?:\.(\d{1,2})0*)?$/.exec(normalizeNumber(String(value)));
  if (!match || (match[1] && !signed)) return null;
  const h = Number(match[2]) * 100 + Number((match[3] || '').padEnd(2,'0'));
  return Number.isSafeInteger(h) ? (match[1] ? -h : h) : null;
}
export function day(value, windowStart) {
  let s = normalizeNumber(String(value ?? ''));
  // The Excel export uses M/D/YY. Only an explicitly declared 100-year
  // window can disambiguate the century. ISO dates never use the window.
  const legacy = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?: (\d{1,2}):([0-5]\d):([0-5]\d) (AM|PM))?$/i.exec(s);
  if (legacy) {
    let year = Number(legacy[3]);
    if (legacy[4] && (Number(legacy[4]) < 1 || Number(legacy[4]) > 12)) return null;
    if (legacy[3].length === 2) {
      if (!Number.isInteger(windowStart) || windowStart < 1000 || windowStart > 9900) return null;
      year = windowStart + (year - windowStart % 100 + 100) % 100;
    }
    s = [year,legacy[1].padStart(2,'0'),legacy[2].padStart(2,'0')].join('-');
  }
  if (!/^\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(s)) return null;
  const ms = Date.parse(s);
  if (!Number.isFinite(ms) || new Date(s.slice(0,10)).toISOString().slice(0,10) !== s.slice(0,10)) return null;
  return /(Z|[+-]\d\d:\d\d)$/.test(s) ? new Date(ms + 10800000).toISOString().slice(0,10) : s.slice(0,10);
}

// Build typed indexes so a contract ID cannot accidentally match an invoice number.
// The publisher must validate bridge keys and keep complete issue families together.
const rank = { efaa:1, housing:1, subscription:1, tobacco:1, accommodation:1, installment:1,
  claim:1, deed:2, execution:2, contract:3, investor:4 };
function publish(name,row,issue,add) {
  if (name === 'VIOLATIONS_REPORT') add('efaa',row.efaa_violation_number,issue);
  if (name === 'SHAMEL') add('deed',row.request_number,issue);
  if (name === 'TOBACCO_INVOICES') add('tobacco',row.facility_id,issue);
  if (name === 'ACCOMMODATION_INVOICES') add('accommodation',row.facility_id,issue);
  if (name === 'EXECUTED_AGAINST') add('execution',row.execution_number,issue);
  if (name.startsWith('SANAD_')) {
    add('claim',row.claim_id,issue);
    add('execution',row.execution_request_number,issue);
    add('contract',row.contract_number,issue);
  }
  if (name.startsWith('FURAS')) {
    add('installment',row.installment_id,issue);
    add('contract',row.contractnumber || row.contractid,issue);
    if (name === 'FURAS_CONTRACT') add('investor',row.investorid,issue);
  }
}

export function attachEvidence(issues, sources, count, windowStart) {
  if (!Object.keys(sources).length) return;
  const index = new Map();
  function add(type,value,issue) {
    if (!id(value)) return;
    const key = type + ':' + id(value);
    if (!index.has(key)) index.set(key,new Set());
    index.get(key).add(issue);
  }
  for (const issue of issues) {
    add('reference',issue.number,issue);
    add('reference',issue.account,issue);
    add('subscription',issue.subscription,issue);
    if (issue.biller === '171' || issue.lines.some(l=>l.isHousing)) {
      for (const ref of [issue.number,issue.account]) if (ref.length >= 10)
        add('housing',ref.slice(0,ref.length === 24 ? 12 : 10),issue);
    }
  }
  const inputs = [];
  for (const [table,rows] of Object.entries(sources)) {
    const short = table.split('.').pop().toLowerCase();
    if (!Array.isArray(rows)) throw new Error('Expected rows for ' + short);
    if (short === 'gfs_settlements' || short === 'ads_revenues_temp_schema_gfs_settlements_df') {
      count('AGGREGATE_ONLY',rows.length);
      continue;
    }
    const route = routes.get(short);
    if (!route) throw new Error('Unsupported evidence table ' + short);
    const [,name,field,via,fields] = route;
    const [type,key] = via.split(':');
    inputs.push({name,field,type,key,fields:fields.split(' '),rows});
  }
  inputs.sort((a,b) => (rank[a.type] || 0) - (rank[b.type] || 0));
  for (const {name,field,type,key,fields,rows} of inputs) {
    for (const raw of rows) {
      const row = clean(raw);
      const refs = [...new Set([row[field],row.invoice_number,row.account_id,row.bill_number].map(id).filter(Boolean))];
      const biller = id(row.sadad_biller_id || row.biller_key);
      const sets = refs.map(ref => index.get('reference:' + ref)).filter(Boolean);
      const bridge = type && index.get(type + ':' + id(row[key]));
      // A supplied direct reference that contradicts a second direct match must be reviewed.
      if (sets.length && sets.length !== refs.length) {
        count(name + '_KEY_CONFLICT');
        continue;
      }
      if (bridge) sets.push(bridge);
      const candidates = [...(sets[0] || [])].filter(x => sets.every(set => set.has(x)) &&
        (!biller || x.biller === biller) &&
        (!row.issue_id || x.issueId === id(row.issue_id)) &&
        (!row.issue_date || x.issueDate === day(row.issue_date,windowStart)));
      if (candidates.length !== 1) {
        count(name + (candidates.length ? '_AMBIGUOUS' : sets.length ? '_KEY_CONFLICT' : '_UNMATCHED'));
        continue;
      }
      const issue = candidates[0];
      const value = amount(row.invoice_value_sar ?? row.total_amount);
      const conflict = value !== null && value !== issue.gross;
      if (conflict) count(name + '_AMOUNT_CONFLICT');
      const matchedBy = [];
      if (issue.account && refs.includes(issue.account)) matchedBy.push('Account Id');
      if (refs.includes(issue.number)) matchedBy.push('Bill Number');
      if (bridge) matchedBy.push(type);
      // No legacy money, free text, investor identifiers or customer details in the output.
      const details = Object.fromEntries(fields.filter(k => id(row[k]) && !k.endsWith('_sar') && k !== 'total_amount')
        .map(k => [k,id(row[k])]));
      issue.links.push({source:name,conflict,matchedBy,...details});
      publish(name,row,issue,add);
    }
  }
}
