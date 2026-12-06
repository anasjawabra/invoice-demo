// ShareServiceInternal contract previews are entirely local to the browser.
// This module intentionally has no HTTP client, backend URL, or network fallback.
import preview from '../data/demo/investmentContracts.json';
import { contractsCsvRows, installmentsCsvRows, csvText } from '../data/furasExport';

function ready(value, { signal } = {}) {
  if (signal?.aborted) { const error = new Error('Aborted'); error.name = 'AbortError'; throw error; }
  return structuredClone(value);
}
function contractOf(no) {
  const key = String(no || '');
  const contract = Object.prototype.hasOwnProperty.call(preview.details, key) ? preview.details[key] : null;
  if (contract) return contract;
  const error = new Error('Contract not found');
  error.status = 404; error.body = { error: 'contract_not_found' };
  throw error;
}
const active = (value) => value !== null && value !== undefined && value !== '' && value !== 'all';
function matches(row, { q = '', filter = {} } = {}) {
  const records = preview.details[row.no].records;
  const search = String(q).trim().toLocaleLowerCase();
  if (search && ![row.no, ...records.flatMap((record) => [record.opportunityNumber, record.opportunityName])].some((value) => String(value || '').toLocaleLowerCase().includes(search))) return false;
  // All applied filters must be satisfied by one record of the contract.
  // A match still displays the complete contract, including its differing records.
  return records.some((record) =>
    (!active(filter.municipality) || record.municipality?.code === filter.municipality)
    && (!active(filter.rental) || record.rentalStatus === filter.rental)
    && (!active(filter.type) || record.contractType === filter.type)
    && (!active(filter.status) || record.status === filter.status)
    && (!filter.startFrom || (record.startDate && record.startDate >= filter.startFrom))
    && (!filter.startTo || (record.startDate && record.startDate <= filter.startTo)));
}
const csv = (rows) => new Blob([csvText(rows)], { type: 'text/csv;charset=utf-8' });

export const investmentContracts = {
  connected: false,
  async filters(options) { return ready(preview.filters, options); },
  async contracts(body = {}, options) {
    const rows = preview.contracts.filter((row) => matches(row, body));
    const pageSize = body.all ? Math.max(1, rows.length) : Math.min(100, Math.max(1, Math.trunc(Number(body.pageSize) || 25)));
    const page = body.all ? 0 : Math.max(0, Math.trunc(Number(body.page) || 0));
    return ready({ rows: rows.slice(page * pageSize, (page + 1) * pageSize), total: rows.length, page, pageSize }, options);
  },
  async contract(no, options) { return ready(contractOf(no), options); },
  async exportContracts(body = {}, { ar = false, ...options } = {}) {
    const all = await investmentContracts.contracts({ ...body, all: true }, options);
    return csv(contractsCsvRows(all.rows, ar));
  },
  async exportInstallments(no, { ar = false, ...options } = {}) {
    const contract = await investmentContracts.contract(no, options);
    return csv(installmentsCsvRows(contract.payments.rows, ar));
  }
};
