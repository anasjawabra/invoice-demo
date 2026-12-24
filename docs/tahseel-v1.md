# NCGR Tahseel invoice mapping • V1

Tahseel owns the invoice, allocation, payment and settlement facts for the configured invoice service. Operational sources can add context to a Tahseel issue. Keep their facts separate so that adding a contract, license, payment reference, objection or enforcement record never increases a financial total.

## Where to start

| File | Responsibility |
| --- | --- |
| Mapping workbook v1.4 (shared internally) | Field definitions, organization rules, evidence routes, page impacts and acceptance cases |
| [Mapper](../server/tahseel.js) | Build a current issue from its complete line set, validate its allocations and classify payment evidence |
| [Evidence registry](../server/tahseelEvidence.js) | Map each staging table name or short alias to a direct reference, optional bridge and permitted return fields |
| [Adapter](../server/tahseelStore.js) | Project a limited snapshot into the existing authenticated invoice service |
| [Projector](../scripts/project-tahseel.mjs) | Project complete partitions sequentially for offline loading |
| [Contract tests](../tests/tahseel.test.mjs) | Executable examples of the two references, bridges, conflicts, scopes, filters and financial rules |
| [SQLite example](examples/tahseel/) | Synthetic invoice lines, pre-exclusion reconciliation and ten checks for a single snapshot |

The registry covers the tables identified in the page inventory. Its column names define a normalized input contract. Validate each physical column and relationship with the Data Bank catalog before enabling its extract. Where the source lacks a direct invoice field, derive it through an approved bridge in the publisher or use the typed bridge declared in the registry. Never infer an invoice from a name, a similar number, or a matching amount. A missing feed means coverage is unknown.

## Local service

Use a private, small UTF-8 JSON snapshot for integration testing. Keep it outside the repository and web root. Set the variables on the server process only. Restart the service to publish a new immutable version.

```powershell
$env:IIM_INVOICE_SOURCE = 'tahseel'
$env:IIM_TAHSEEL_FILE = 'C:\private\iim\current.json'
npm run dev
```

The file selects Tahseel. Setting the source to `tahseel` without a file fails closed. Leaving both variables unset retains the existing demo. Configured mode rejects legacy invoice uploads. Confirm `primarySource = TAHSEEL` and the expected version on authenticated `GET /api/meta` before opening reports. Roll back to the previous approved snapshot by changing the file and restarting.

The following is the input shape. The empty arrays stand for complete extracts. See the tests for synthetic records.

```json
{
  "version": "release-id",
  "TAHSEEL": [],
  "sources": {
    "INVOICES": [],
    "ENT_REVENUES": [],
    "NOT_COLLECTED": [],
    "RIYADH_INVOICES": [],
    "FURAS": [],
    "BALADY_BILLS": []
  }
}
```

Any registered alias or its staging name is accepted in `sources`. Supply each feed once. Add `asOf` for the verified snapshot date in Riyadh. Use ISO dates with four-digit years. A timestamp with an offset is converted to the Riyadh business day. An unzoned timestamp is already local. Use `dateWindowStart` only for an extract whose two-digit years have a confirmed century window. History has no minimum issue year.

## Identity and enrichment

1. Preserve identifiers as trimmed text, including leading zeros. Convert source column names to lowercase with spaces replaced by underscores. Resolve change versions, deletion events and duplicate deliveries upstream. Publish a consistent header on all the lines of a single issue.
2. Group by `sadad_biller_id`, `bill_number` and verified `issue_id` when numbers are reused. A conflicting header goes to review. Use `line_id` only when the publisher can prove it identifies one line. Equal GFS codes or amounts can represent distinct charges.
3. Index **both** `account_id` and `bill_number` for every issue. Collapse duplicate references to the same issue. Keep all candidates when the same text occurs on several issues, including issues held for review. Use the biller, issue identifier and issue date when supplied. Require a unique intersection of matching references. Ambiguous and inconsistent rows stay detached. Keep `matchedBy` on each accepted link.
4. Resolve child rows in dependency order. Examples include violation → execution → NAQD, installment → contract → investor, and invoice → facility. Only approved metadata enters the related records. Multiple evidence rows remain separate from financial allocations. Broad parent records shared by multiple invoices require a validated upstream relationship. The adapter holds ambiguous matches.
5. Use `sadad_reference` for a verified outbound SADAD reference or set `sadadField` to the agreed normalized field on the batch. Keep the biller with it. Both enrichment references remain searchable even if that outbound mapping is pending.
6. Keep `GFS_SETTLEMENTS` as an aggregate control. It has no issue key. Reconcile by aligned period, entity, scope and GFS outside the row join. A historical invoice found only in another system goes to the unmatched report.

## Money and dates

- Read `bill_amount` once per issued bill. Reconcile the sum of `revenue_amount` over all beneficiaries to that header before splitting. Use integer halalas throughout the projection. Fields such as `gross`, `paid`, `h`, `allocated` and control amounts in the projected output use halalas. The UI service exposes SAR.
- Apply **Ownership**, **FBC Mapping** and **Municipality Map** v1.4 once per charge before grouping. Use the same issue-time assignment for billing, debt and later receipts. The approved housing beneficiary rolls up to Diwan. The biller and evidence tables cannot establish ownership.
- Send the full beneficiary as text, retaining leading zeros. The adapter also accepts exact registered nine-digit source keys and six-digit local keys. Use `verified_baladya_key` only for an independently verified charge allocation. A raw Finance lookup alone cannot assign a missing owner. Keep the actual beneficiary, source key and reporting key on each line.
- The adapter resolves the local reference automatically. An explicit `municipality_ref_id` can narrow a parent group within that Amanah. A parent alone has no municipality. The 17 self records have no municipal reference and require a matching issuing agency for direct issuance. Conflicting or unknown local evidence leaves an eligible share at its parent for review.
- Both Arraya keys, `006708` and `017706`, report under Al Ahsa as `MREF-009-001` for all periods. Historical Hafr Al Batin `006102` stays under Eastern Province. Independent `018` stays separate. No date boundary is inferred.
- The app preserves the original 267 references and appends four internal IDs. These IDs are local to this application.

| Source key | Unit | Application reference | Source detail |
| --- | --- | --- | --- |
| `019003201` | Al Ula, Madinah | `MREF-005-017` | MOF and Finance |
| `019003708` | Abu Rakah, Madinah | `MREF-005-018` | MOF only. Leave Finance blank. Tabuk keeps `MREF-011-013`. |
| `019008008` | Al Safra, Qassim | `MREF-008-028` | Finance `008008`. Preserve any supplied beneficiary. Never generate an MOF ID. |
| `019006102` | Hafr Al Batin, historical | `MREF-003-015` | Eastern Province at issue and settlement |

- Exclude external shares and VAT GFS 11411 from ministry measures. External and VAT controls overlap on external VAT. Subtract the overlap once when reconciling gross totals. Missing GFS with proven ownership maps to Other Revenue. Legacy information cannot rewrite charge ownership, GFS or amount.
- Hold missing or inconsistent allocations. Only `verified_full_owner` with independent `ownership_evidence` permits replacement of the entire unusable allocation after removing known VAT and checking for external lines. Retain the proof in the restricted audit store.
- Use `creation_date` for issuance, `payment_date` for payer credit and `reconciliation_date` for ministry receipts. A confirmed payment awaiting reconciliation reduces payer debt and remains pending. For an undated PAID record, a verified observation date can establish the current pending balance. Earlier unknown periods stay under review. Never infer settlement from a payment channel, payment date or collection date.
- Normalize payment states upstream. V1 recognizes PAID, RECON, RECONCILED and SETTLED for positive credit. A partial payment on multiple lines requires verified `allocated_paid_sar` on every line. Unresolved payment evidence holds the affected balance outside debt and receipts. A cancellation date alone is insufficient. Require confirmed cancellation and its effective date. Use `verified_due_date` or a unique approved due-date link for aging.
- At a common cutoff, net billed equals reconciled amounts on that issue cohort plus paid pending settlement plus payment review plus unpaid. A cash-period report instead includes every receipt reconciled in that period, including older issues.

## Required Data Bank deliverables for V1

| Deliverable | Minimum contract | Handling until supplied |
| --- | --- | --- |
| Payment event ledger | Stable payment and issue IDs, amounts, status, payer and reconciliation timestamps, and charge allocations. Publish a consistent issue snapshot for V1 and retain event history for accurate period reports. | Distinct payment references or conflicting positive-payment dates produce `MULTIPLE_PAYMENTS`. Never sum repeated invoice headers. |
| Reversals and refunds | Event type, signed amount, effective date, original payment link and affected charge IDs. Resolve cancellations and net balances at each cutoff. | Refund or reversal states and negative financial rows produce `REVERSAL`. |
| Change and delivery identity | Stable issue and line IDs, delivery ID, version sequence and tombstones. Publish one current version per line. | Matching unkeyed details that overrun the header produce `POSSIBLE_DUPLICATE_DELIVERY`. Identical amounts alone never justify deduplication. A matching verified line ID permits an exact replay. |
| Effective events | Confirmed cancellation, effective cancellation date, actual due date and source timezone | Undated cancellations stay visible as `cancellation_review`. Preserve confirmed credits and hold the unresolved balance for review. Undated debt has status `due_unknown` and its own `unknown` aging bucket. |

Publisher support is required and has not been confirmed. If it cannot provide these deliverables, implement an event ledger and an idempotent replay policy before activating affected history. The snapshot adapter cannot reconstruct payment dates from cumulative amounts.

## Intake controls and data quality

Identifiers remain text. Arabic and Persian numerals are normalized to ASCII. Valid comma and Arabic thousands groups and Arabic decimal marks are accepted. Malformed amounts and contradictory header totals remain unknown.

The authenticated quality endpoint and snapshot quality block expose `tahseelReconciliation` only with unrestricted geographic access. This is an intake control for the entire active snapshot before report filters. Source value equals ministry allocations plus external allocations excluding VAT plus all VAT plus any remaining out-of-scope value plus rejected headers. A bill composed entirely of external fees or VAT already contributes to those buckets, so its out-of-scope status adds no second value. The diagnostic controls retain the external VAT overlap for audit.

Each reason has a count, `amountSar`, `knownAmountSar` and `unknownCount`. A missing amount makes the total null and the control incomplete. A zero known difference alone never proves reconciliation. Missing identity rows are reported individually because they cannot safely be grouped. The source count excludes deleted rows and exact keyed redeliveries. These controls cover supplied records only. Validate completeness separately against publisher control totals.

## Production handoff

The repository provides an invoice adapter and a partition projector. Binding authorized Data Bank extracts and deploying a persistent query store are separate steps. The local JSON reader materializes a whole snapshot in memory. Keep full historical volumes out of that process.

1. Maintain a global reference index keyed on reference text and biller with issue ID, date and reference type. Union the two reference streams and deduplicate by reference and issue, retaining both labels. Resolve collisions across **all** partitions before dispatch. Do this for typed bridge keys as well. Keep a review queue of rejected, ambiguous and unmatched source records with source row identifiers in a restricted area.
2. For each release, take a consistent source watermark and partition by complete issue families. Bring all related lines and validated evidence to the same worker. Resolve cross-partition ambiguity globally or withhold the evidence. Never split a multiline bill by file row, page or source table. Handle reversals, refunds and multiple payment events in a persistent event ledger before projecting a snapshot. V1 models a single cumulative payment with one reconciliation date per issue.
3. To exercise the mapper offline, stream one full input object per UTF-8 NDJSON line. Include a unique string `partitionId` on every line and one common release `version`. Bound the size of each partition to the worker memory budget. The CLI reads standard input and writes one result per partition on standard output. In a shell with stream redirection, run the command below.

```sh
node scripts/project-tahseel.mjs < private-input.ndjson > private-projection.ndjson
```

4. Each output contains `issues`, `controls`, `counts` and `rejects`. Stage results privately and discard partial output on a nonzero exit. Enforce a unique release and partition key during loading. Compare accepted issues, rejects, exclusions, pending balances and net amounts against source controls. Track coverage by table, match method, biller and issue period. Adding evidence must preserve financial totals. Rebuild changed issues and all affected reporting periods when a source correction arrives.
5. Persist issue headers, charge lines, receipt events and evidence links at separate grains. Index the reference and contract bridges. Materialize daily aggregates by issue date and reconciliation date, beneficiary, FBC, municipality, source and GFS. Apply the same access rules to totals, drill-downs and exports. Count distinct issues across shares. Use the projected data in a database-backed implementation of the existing APIs. The local service takes the original JSON envelope, not the CLI output.
6. Validate the deployed columns, biller reference, historical crosswalk, cancellation and payment-state mappings, scope permissions and refresh reconciliation on staging. Load-test representative volumes, late updates and shared references before releasing to users. Keep the last accepted release available for rollback.

## Verification

For the standalone SQLite 3.35+ example, open a fresh in-memory database and run these commands in the SQLite shell from the repository root.

```text
.bail on
.read docs/examples/tahseel/01_fixture.sql
.read docs/examples/tahseel/Tahseel_reference.sql
.read docs/examples/tahseel/03_assert.sql
```

All ten checks should return 1. The example assumes a single issue per biller and bill number. Use the application mapper and contract tests for reused numbers, evidence links and access rules.

- `npm run test:tahseel` checks every registered direct route with each alias, a set of indirect links, scope, receipts, replay handling, date parsing, controlled activation and partition isolation.
- `npm run test:deployment -- --tahseel` builds an isolated server with synthetic data, signs in and checks the two references and contract filter over HTTP.
- `npm run test:ui-text` builds the UI in memory and checks Arabic display text while leaving normalization regexes intact.
- `npm test` runs the project regression suite. `npm run test:deployment` exercises the default deployment independently.

These checks exercise local contracts. Production coverage, performance and field semantics require the authorized staging feed.
