// The backend DTO is kept at this boundary; the customer-approved pages retain their view model.
// Unknown business values stay null. Backend conflict metadata is retained; amounts are never summed.
export const CONTRACT_FIELD_KEYS = {
  opportunityNumber: 'opportunityNo', opportunityName: 'opportunityName', contractType: 'serviceType',
  status: 'approvalStatus', rentalStatus: 'executionStatus', renewalStatus: 'renewalStatus',
  awardingDate: 'awardingDate', signingDate: 'signingDate', startDate: 'startDate', endDate: 'endDate',
  handoverPlanned: 'plannedHandoverDate', handoverActual: 'actualHandoverDate',
  contractValue: 'contractValue', annualValue: 'annualValue', valueWithVat: 'valueIncludingVat',
  calculatedValue: 'calculatedValue', durationMonths: 'durationMonths', term: 'contractTerm',
  municipality: 'municipality', subMunicipality: 'subMunicipality'
};
export const INSTALLMENT_FIELD_KEYS = {
  opportunityNumber: 'opportunityNo', batchNumber: 'batchNumber', batchYear: 'year', batchMonths: 'months',
  batchEndDate: 'endDate', paymentType: 'type', method: 'collectionMethod', dueDate: 'dueDate',
  invoiceDate: 'invoiceDate', payable: 'payable', vatAmount: 'vat', paid: 'paid', outstanding: 'outstanding',
  status: 'status', paymentDate: 'paymentDate'
};
export const fieldValue = (field) => ({
  flag: field?.flag ?? null, status: field?.status || 'MISSING', value: field?.status === 'AVAILABLE' ? (field.value ?? null) : null,
  alternatives: field?.alternatives || [], hasMissing: field?.hasMissing ?? true, hasInvalid: field?.hasInvalid ?? false,
  displayValue: field?.displayValue ?? null, displayAlternatives: field?.displayAlternatives || [], statusLabel: field?.statusLabel ?? null
});
// Display text is kept separate from raw identities, enums, filter values and amounts.
export function displayForValue(field, value) {
  if (value == null || !field) return null;
  if (field.status === 'AVAILABLE' && field.value === value) return field.displayValue ?? null;
  const index = (field.alternatives || []).indexOf(value);
  return index < 0 ? null : field.displayAlternatives?.[index] ?? null;
}
const fieldsOf = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, fieldValue(field)]));
const valuesOf = (field) => field.status === 'AVAILABLE' ? [field.value] : field.status === 'CONFLICT' ? field.alternatives : [];
const aggregate = (field, conflict = 'conflict') => ({
  ...field, state: field.status === 'AVAILABLE' ? 'single' : field.status === 'CONFLICT' ? conflict : 'none',
  distinct: field.alternatives.length, flag: field.flag ?? null
});

export function contractQuery({ q, page = 0, pageSize = 25, filter = {} } = {}, paged = true) {
  const optional = (v) => v === undefined || v === null || v === '' || v === 'all' ? null : v;
  return {
    ...(paged ? { pageNo: page + 1, pageSize } : {}), search: optional(q?.trim()),
    municipalityId: optional(filter.municipality), executionStatus: optional(filter.rental),
    serviceType: optional(filter.type), startDateFrom: optional(filter.startFrom), startDateTo: optional(filter.startTo)
  };
}
export function adaptContractRow(row) {
  const fields = fieldsOf(row.fields);
  const f = (key) => fieldValue(fields[key]);
  const options = (key) => valuesOf(f(key)).map((value) => ({ value, label: displayForValue(f(key), value) }));
  const opportunityName = f('opportunityName');
  const namePreview = opportunityName.value ?? (opportunityName.status === 'CONFLICT' ? opportunityName.alternatives[0] ?? null : null);
  return {
    no: row.contractNo, records: row.sourceRecordCount == null ? null : Number(row.sourceRecordCount),
    opportunities: row.opportunityCount == null ? null : Number(row.opportunityCount), fields,
    // Existing list preview: one candidate followed by +N more. The business field above stays CONFLICT/null.
    name: { ...aggregate(opportunityName, 'several'), value: displayForValue(opportunityName, namePreview) ?? namePreview },
    start: aggregate(f('startDate'), 'differs'), end: aggregate(f('endDate'), 'differs'),
    contractValue: aggregate(f('contractValue')), annualValue: aggregate(f('annualValue')), valueWithVat: aggregate(f('valueIncludingVat')),
    investors: row.investors ? row.investors.map(i => ({ masked: i.maskedId, found: i.found })) : valuesOf(f('investorId')).map((masked) => ({ masked, found: null })),
    investorName: null, // Not supplied by the current list DTO.
    executionStatuses: options('executionStatus'), statuses: options('approvalStatus'), types: options('serviceType'),
    municipalities: f('municipality').value == null ? [] : [{ code: f('municipalityId').value, sourceName: f('municipality').value }]
  };
}
export function adaptRecord(record) {
  const fields = fieldsOf(record.fields);
  const flat = Object.fromEntries(Object.entries(CONTRACT_FIELD_KEYS).map(([key, source]) => [key, fieldValue(fields[source]).value]));
  return {
    ...flat, fields, dateFlags: Object.fromEntries(['startDate', 'endDate', 'signingDate', 'awardingDate'].filter(k => fields[k]?.flag).map(k => [k.toLowerCase(), fields[k].flag])),
    municipality: flat.municipality == null ? null : { code: fieldValue(fields.municipalityId).value, sourceName: displayForValue(fields.municipality, flat.municipality) ?? flat.municipality, flag: fieldValue(fields.municipalityId).value === '002' ? 'confirm_entity_scope' : null },
    // IDs do not establish a resolved contract-number relationship.
    primaryLink: record.primaryLink ?? null, renewalLink: record.renewalLink ?? null
  };
}
const apiDataset = { mode: 'api', scope: 'Contract-Approved', subset: null };
export function adaptFilters(dto) {
  // Legacy strings can occur while the backend is being rolled out; current DTOs use Option objects.
  const options = (items = []) => items.map((item) => typeof item === 'string' ? { value: item, label: null } : { value: item.value, label: item.labels?.join(' / ') || item.value });
  return { dataset: apiDataset, contracts: {
    byMunicipality: (dto.municipalities || []).map((m) => ({ code: m.value, sourceName: m.labels?.join(' / ') || m.value })),
    byRental: options(dto.executionStatuses),
    byType: options(dto.serviceTypes),
    byStatus: options(dto.approvalStatuses)
  } };
}
export function adaptDetail(dto, schedule) {
  const investors = dto.investors || [];
  const names = [...new Set(investors.map((i) => { const field = fieldValue(i.name); return displayForValue(field, field.value) ?? field.value; }).filter((value) => value !== null))];
  return {
    contractNumber: dto.contract.contractNo, dataset: { ...apiDataset, coverage: dto.coverage ?? null }, scope: dto.hiddenRecords == null ? null : { status: 'Contract-Approved', hiddenRecords: dto.hiddenRecords },
    fields: fieldsOf(dto.contract.fields), records: (dto.records?.length ? dto.records : [dto.contract]).map(adaptRecord),
    recordCount: dto.contract.sourceRecordCount == null ? null : Number(dto.contract.sourceRecordCount),
    opportunityCount: dto.contract.opportunityCount == null ? null : Number(dto.contract.opportunityCount),
    investor: { ids: investors.map((i) => ({ masked: i.maskedId ?? null, found: i.found ?? null })), nameAvailable: names.length > 0, names: names.map((name) => ({ en: name, ar: name })) },
    installmentCount: dto.installmentCount == null ? null : Number(dto.installmentCount),
    payments: { pageNo: schedule?.pageNo ?? 1, pageSize: schedule?.pageSize ?? 25, rows: schedule?.rows || [], rowsInExtract: schedule?.total ?? (dto.installmentCount == null ? null : Number(dto.installmentCount)), coverage: schedule?.coverage ?? null },
    bills: { refs: (dto.invoices || []).map((i) => ({ number: i.number, views: i.views ?? (i.source ? [i.source.split('.')[0]] : []), managementRequestIds: i.managementRequestIds ?? null })), numbersNotRetained: dto.numbersNotRetained ?? null, installmentLink: dto.installmentLink ?? null }
  };
}
export function adaptInstallment(row) {
  const fields = fieldsOf(row.fields);
  return { id: row.id ?? null, fields, dateFlags: Object.fromEntries(Object.entries(INSTALLMENT_FIELD_KEYS).filter(([,source]) => fields[source]?.flag).map(([key,source]) => [key,fields[source].flag])), upcoming: typeof row.upcoming === 'boolean' ? row.upcoming : null,
    ...Object.fromEntries(Object.entries(INSTALLMENT_FIELD_KEYS).map(([key, source]) => [key, fieldValue(fields[source]).value])) };
}
