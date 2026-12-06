import assert from 'node:assert/strict';

const originalFetch = globalThis.fetch;
let networkCalls = 0;
globalThis.fetch = () => { networkCalls += 1; throw new Error('Contract previews must not use a network service'); };
const { investmentContracts: contracts } = await import('../src/api/investmentContractsClient.js');
let groups = 0;
const check = async (name, run) => { try { await run(); groups += 1; } catch (error) { error.message = `${name}: ${error.message}`; throw error; } };

try {
  await check('local preview is labelled and has complete list pagination', async () => {
    assert.equal(contracts.connected, false);
    assert.equal((await contracts.filters()).dataset.mode, 'demo');
    const first = await contracts.contracts({ page: 0, pageSize: 25 });
    const second = await contracts.contracts({ page: 1, pageSize: 25 });
    assert.equal(first.total, 36); assert.equal(first.rows.length, 25); assert.equal(second.rows.length, 11);
    assert.equal(new Set([...first.rows, ...second.rows].map((row) => row.no)).size, 36);
    assert.ok(first.rows.every((row) => row.no.startsWith('DEMO-CT-')));
  });
  await check('search includes secondary opportunities and Arabic names, with a usable empty state', async () => {
    assert.deepEqual((await contracts.contracts({ q: 'demo-op-006-b' })).rows.map((row) => row.no), ['DEMO-CT-2026-006']);
    assert.equal((await contracts.contracts({ q: 'مجمع تجاري' })).total, 6);
    assert.equal((await contracts.contracts({ q: 'there-is-no-such-contract' })).total, 0);
    assert.equal((await contracts.contracts({ q: '' })).total, 36);
  });
  await check('existing filter choices and date range apply to the same underlying contracts', async () => {
    const filters = await contracts.filters();
    assert.equal(filters.contracts.byMunicipality.length, 6);
    assert.equal(filters.contracts.byType.length, 6);
    assert.equal(filters.contracts.byRental.length, 4);
    assert.equal((await contracts.contracts({ filter: { municipality: '001' } })).total, 6);
    assert.equal((await contracts.contracts({ filter: { type: 'Telecom Tower Rental' } })).total, 6);
    assert.equal((await contracts.contracts({ filter: { rental: 'started' } })).total, 9);
    const dates = await contracts.contracts({ filter: { startFrom: '2027-01-01', startTo: '2027-12-31' } });
    assert.equal(dates.total, 9); assert.ok(dates.rows.every((row) => row.start.value.startsWith('2027-')));
    assert.equal((await contracts.filters()).contracts.byType.length, 6, 'global options do not shrink with the last filter');
  });
  await check('combined filters use a single record and retain differing records of a matched contract', async () => {
    const result = await contracts.contracts({ filter: { municipality: '001', rental: 'started', type: 'Investment opportunity' } });
    assert.equal(result.total, 3);
    const multi = await contracts.contracts({ q: 'DEMO-CT-2026-006', filter: { type: 'Seasonal Temporary Rental' } });
    assert.equal(multi.total, 1); assert.equal(multi.rows[0].records, 2); assert.equal(multi.rows[0].opportunities, 2);
  });
  await check('detail opens directly and preserves investors, versions, multi-opportunity schedules and renewal links', async () => {
    const detail = await contracts.contract('DEMO-CT-2026-006');
    assert.equal(detail.recordCount, 2); assert.equal(detail.opportunityCount, 2); assert.equal(detail.payments.rows.length, 16);
    assert.equal(new Set(detail.payments.rows.map((row) => [row.opportunityNumber, row.batchNumber, row.batchYear].join('|'))).size, 16);
    assert.equal(detail.investor.nameAvailable, true);
    assert.ok(detail.investor.names[0].en && detail.investor.names[0].ar);
    assert.ok(detail.investor.ids[0].masked.startsWith('•'));
    assert.equal((await contracts.contract('DEMO-CT-2026-003')).records[0].renewalLink.contractNumber, 'DEMO-CT-2026-007');
  });
  await check('conflict, missing amounts and empty schedules remain separate from real zero', async () => {
    const list = await contracts.contracts({ all: true });
    const versioned = list.rows.find((row) => row.no === 'DEMO-CT-2026-003');
    assert.equal(versioned.contractValue.state, 'conflict'); assert.equal(versioned.contractValue.value, null);
    assert.equal(versioned.end.state, 'differs');
    const missing = (await contracts.contract('DEMO-CT-2026-021')).payments.rows;
    assert.ok(missing.some((row) => row.paid === null && row.outstanding === null));
    assert.ok(missing.some((row) => row.paid === 0));
    assert.equal((await contracts.contract('DEMO-CT-2026-036')).payments.rows.length, 0);
    assert.equal((await contracts.contract('DEMO-CT-2026-036')).records[0].handoverPlanned, null);
  });
  await check('CSV downloads contain all matched rows and all installments in both existing languages', async () => {
    const body = { page: 1, pageSize: 1, filter: { municipality: '001' } };
    const english = await (await contracts.exportContracts(body)).text();
    const arabic = await (await contracts.exportContracts(body, { ar: true })).text();
    assert.equal(english.trim().split('\r\n').length, 7); assert.equal(arabic.trim().split('\r\n').length, 7);
    assert.match(english, /Demo investor name/); assert.match(arabic, /رقم العقد/);
    const payments = await (await contracts.exportInstallments('DEMO-CT-2026-006')).text();
    assert.equal(payments.trim().split('\r\n').length, 17);
  });
  await check('cancellation, not-found and caller mutations do not break subsequent previews', async () => {
    const controller = new AbortController(); controller.abort();
    await assert.rejects(contracts.filters({ signal: controller.signal }), (error) => error.name === 'AbortError');
    await assert.rejects(contracts.contract('unknown'), (error) => error.status === 404);
    await assert.rejects(contracts.contract('__proto__'), (error) => error.status === 404);
    const first = await contracts.contracts(); const original = first.rows[0].investors[0].masked;
    first.rows[0].investors[0].masked = 'changed by a caller';
    assert.equal((await contracts.contracts()).rows[0].investors[0].masked, original);
  });
  assert.equal(networkCalls, 0);
  console.log(`contracts preview: ${groups} groups passed with zero fetch calls`);
} finally { globalThis.fetch = originalFetch; }
