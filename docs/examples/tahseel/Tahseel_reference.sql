-- Tahseel | Developer reference for SQLite 3.35+ | one clean snapshot per connection
-- All amounts use integer halalas. All keys are TEXT. Dates are ISO days in Saudi time.
-- Supply these THREE input relations, then run this script in a new session.
-- tahseel_current(row_id, sadad_biller_id, bill_number, subscription_number, account_id,
--   account_number, agency_id, beneficiary_government_entity, gfs_code, revenue_h,
--   bill_h, collected_h, issue_day, recon_day, cancel_day, bill_state, payment_state,
--   sadad_number, payment_reference_number)
-- finance_ref(entity9, amanah_name, municipality_name) -- one row per SEGMENT1 || BALADYA_KEY
-- params(start_day, end_excl, as_of_day, short_days, long_days) -- exactly one row.
-- E.g. sample only: CREATE TEMP VIEW params AS SELECT '2026-09-01' start_day,
--  '2026-10-01' end_excl,'2026-12-17' as_of_day,42 short_days,3600 long_days;
-- as_of_day = inclusive snapshot date; end_excl = first day AFTER the report period.
-- Filter soft deletes upstream AFTER resolving versions. Supply all issue months for cash receipts.
-- Do not append snapshots or use SELECT DISTINCT to deduplicate charge lines.
-- Reject invalid dates upstream; ambiguous 2-digit years must be flagged, never roll dates forward silently.
-- This reference calculates pre-exclusion facts. No assumed exclusion for expiration or a payment window.
CREATE TEMP TABLE th_require(ok INTEGER NOT NULL CHECK(ok=1));
INSERT INTO th_require SELECT COUNT(*)=1 AND MIN(start_day<end_excl AND start_day<=as_of_day
  AND short_days>=0 AND long_days>short_days) FROM params;
CREATE TEMP TABLE th_ref AS SELECT entity9,amanah_name,municipality_name FROM finance_ref;
CREATE UNIQUE INDEX th_ref_id ON th_ref(entity9);
CREATE TEMP TABLE th_parent AS SELECT substr(entity9,1,6) AS entity6,MIN(amanah_name) AS amanah_name
  FROM th_ref GROUP BY 1 HAVING COUNT(DISTINCT amanah_name)=1;
CREATE UNIQUE INDEX th_parent_id ON th_parent(entity6);

-- A complete refresh is shown for reproducible acceptance tests.
-- In production, rebuild complete changed invoices from the current source rows.
CREATE TEMP TABLE th_src AS
SELECT s.*,CASE WHEN length(beneficiary_government_entity)=18 AND
  beneficiary_government_entity NOT GLOB '*[^0-9]*' AND substr(beneficiary_government_entity,10)='000000000'
  THEN substr(beneficiary_government_entity,1,9) END AS entity9,
  CASE WHEN NULLIF(subscription_number,'') IS NULL THEN 'MISSING'
       WHEN NULLIF(account_id,'') IS NULL OR NULLIF(account_number,'') IS NULL THEN 'INCOMPLETE'
       WHEN subscription_number<>account_id OR subscription_number<>account_number THEN 'CONFLICT'
       ELSE 'AGREE' END AS sadad_check
FROM tahseel_current s;
CREATE UNIQUE INDEX th_src_row ON th_src(row_id);
CREATE INDEX th_src_bill ON th_src(sadad_biller_id,bill_number);
CREATE TEMP VIEW th_rejected_keys AS SELECT row_id FROM th_src
WHERE NULLIF(sadad_biller_id,'') IS NULL OR NULLIF(bill_number,'') IS NULL;
-- Bill header identity is separate from the lookup number sent to SADAD.
CREATE TEMP TABLE th_header AS
WITH g AS (
 SELECT sadad_biller_id AS biller, bill_number, MIN(row_id) AS sample_row, COUNT(*) AS n,
  MIN(subscription_number) AS sub, MIN(agency_id) AS issuer,MIN(bill_state) AS state,
  MIN(bill_h) AS gross_h, MIN(collected_h) AS paid_h, SUM(revenue_h) AS items_h,
  MIN(issue_day) AS issued, MIN(recon_day) AS recon, MIN(cancel_day) AS deadline,
  MIN(payment_state) AS pstate, COUNT(DISTINCT sadad_number) AS n_txn,
  COUNT(DISTINCT payment_reference_number) AS n_ref,
  SUM(CASE WHEN sadad_check<>'AGREE' THEN 1 ELSE 0 END) AS account_alerts,
  SUM(CASE WHEN sadad_number<>payment_reference_number OR
      (sadad_number IS NULL)<>(payment_reference_number IS NULL) THEN 1 ELSE 0 END) AS ref_alerts,
  CASE WHEN MIN(bill_h)<>MAX(bill_h) OR COUNT(bill_h)<>COUNT(*) OR MIN(bill_h)<0
    OR COUNT(issue_day)<>COUNT(*) OR MIN(issue_day)<>MAX(issue_day)
    OR MIN(subscription_number)<>MAX(subscription_number)
    OR COUNT(subscription_number) NOT IN (0,COUNT(*))
    OR MIN(agency_id)<>MAX(agency_id) OR COUNT(agency_id) NOT IN (0,COUNT(*))
    OR MIN(bill_state)<>MAX(bill_state) OR COUNT(bill_state) NOT IN (0,COUNT(*))
    THEN 1 ELSE 0 END AS header_error,
  CASE WHEN MIN(collected_h)<>MAX(collected_h) OR COUNT(collected_h)<>COUNT(*)
    OR MIN(recon_day)<>MAX(recon_day) OR COUNT(recon_day) NOT IN (0,COUNT(*))
    OR MIN(payment_state)<>MAX(payment_state) OR COUNT(payment_state) NOT IN (0,COUNT(*))
    THEN 1 ELSE 0 END AS pay_error,
  CASE WHEN MIN(cancel_day)<>MAX(cancel_day) OR COUNT(cancel_day) NOT IN (0,COUNT(*))
    THEN 1 ELSE 0 END AS deadline_error,
  CASE WHEN COUNT(revenue_h)=0 THEN 'NO_ITEMS'
    WHEN COUNT(revenue_h)<>COUNT(*) OR COUNT(NULLIF(gfs_code,''))<>COUNT(*)
      OR COUNT(NULLIF(beneficiary_government_entity,''))<>COUNT(*) THEN 'INCOMPLETE'
    WHEN SUM(revenue_h)<>MIN(bill_h) THEN 'UNBALANCED'
    WHEN MIN(revenue_h)<0 THEN 'ADJUSTMENT_REVIEW' ELSE 'OK' END AS item_status
 FROM th_src WHERE NULLIF(sadad_biller_id,'') IS NOT NULL AND NULLIF(bill_number,'') IS NOT NULL
 GROUP BY sadad_biller_id,bill_number
), h AS (
 SELECT g.*,CAST(julianday(deadline)-julianday(issued) AS INTEGER) AS days_to_deadline,
   COUNT(*) OVER (PARTITION BY biller,sub) AS account_hits FROM g
)
SELECT h.*,
 CASE WHEN sub IS NULL OR sub='' OR account_alerts>0 OR header_error=1 THEN 'CHECK_NUMBER'
      WHEN account_hits>1 THEN 'MULTIPLE_BILLS' ELSE 'ONE_BILL' END AS sadad_match,
 CASE WHEN biller='177' THEN 'CENTRAL' WHEN biller='171' THEN 'HOUSING'
      WHEN substr(issuer,1,3)='019' THEN 'INTERNAL' ELSE 'REVIEW' END AS billing_source,
 CASE WHEN deadline_error=1 THEN 'CHECK_DATE'
      WHEN deadline IS NULL THEN 'UNKNOWN'
      WHEN days_to_deadline IS NULL OR days_to_deadline<0 THEN 'CHECK_DATE'
      WHEN days_to_deadline<=short_days THEN 'SHORT'
      WHEN days_to_deadline>=long_days THEN 'LONG'
      ELSE 'INTERMEDIATE' END AS cancel_window,
 CASE WHEN header_error=1 OR issued>as_of_day THEN 'CHECK_HEADER'
      WHEN pay_error=1 OR n_txn>1 OR n_ref>1 THEN 'CHECK_PAYMENT'
      WHEN recon<issued THEN 'PRE_ISSUE'
      WHEN recon>as_of_day THEN 'FUTURE'
      WHEN paid_h<0 OR paid_h>gross_h OR (paid_h>0 AND paid_h<gross_h) THEN 'CHECK_AMOUNT'
      WHEN recon IS NOT NULL AND paid_h=gross_h AND (pstate='RECON' OR pstate IS NULL)
         THEN 'SETTLED'
      WHEN recon IS NOT NULL OR pstate='RECON' THEN 'CHECK_PAYMENT'
      WHEN paid_h>0 AND pstate='PAID' THEN 'PAID_PENDING'
      WHEN paid_h>0 AND pstate IS NULL THEN 'AMOUNT_ONLY'
      WHEN pstate IS NOT NULL THEN 'CHECK_PAYMENT'
      WHEN state='ME' THEN 'EXPIRED_UNPAID'
      WHEN state='MA' THEN 'OPEN_UNPAID' ELSE 'CHECK_STATE' END AS bucket
FROM h CROSS JOIN params;
CREATE UNIQUE INDEX th_header_pk ON th_header(biller,bill_number);
CREATE INDEX th_header_sadad ON th_header(biller,sub);
-- Only the candidate list is keyed by (biller,sub); multiple hits must not auto-resolve.
CREATE TEMP VIEW th_sadad_candidates AS SELECT biller,sub,bill_number,sadad_match,issued,gross_h
 FROM th_header WHERE NULLIF(sub,'') IS NOT NULL;
CREATE TEMP VIEW th_exceptions AS SELECT * FROM th_header
 WHERE item_status<>'OK' OR sadad_match<>'ONE_BILL' OR ref_alerts>0 OR cancel_window='CHECK_DATE'
 OR bucket NOT IN ('SETTLED','OPEN_UNPAID','EXPIRED_UNPAID','PAID_PENDING');
-- All lines checked together first. Each revenue amount follows its own beneficiary.
CREATE TEMP TABLE th_line AS
SELECT s.row_id,h.biller,h.bill_number,h.billing_source,h.issued,h.recon,h.bucket,h.cancel_window,
 s.beneficiary_government_entity,s.entity9,s.gfs_code,s.revenue_h,
 CASE WHEN s.entity9 IS NULL THEN 'REVIEW_CODE'
      -- Keep the official scope flag separate from temporary review categories.
      WHEN substr(s.entity9,1,3)='019' AND s.gfs_code='11411' THEN 'VAT019'
      WHEN s.entity9 IN ('019003000','019014000') THEN 'REVIEW_019' -- Finance LKP tax entries
      WHEN substr(s.entity9,1,3)='019' AND s.gfs_code IN ('211111','3318212') THEN 'REVIEW_GL'
      WHEN f.entity9 IS NOT NULL AND substr(s.entity9,1,3)='019' THEN 'MUNICIPAL'
      WHEN s.entity9 IN ('019017000','019002000') AND a.entity6 IS NOT NULL
           THEN 'AMANAH_ONLY'
      WHEN substr(s.entity9,1,3)='019' THEN 'REVIEW_019'
      WHEN substr(s.entity9,1,3)='069' THEN 'HOUSING'
      WHEN s.entity9 IN ('777013000','777005000','063006002') THEN 'HOLD_NAME'
      WHEN s.entity9='041003000' AND s.gfs_code='11411' THEN 'VAT_OTHER'
      WHEN s.entity9='028002000' AND s.gfs_code='142171' THEN 'POST'
      ELSE 'OTHER_SCOPE' END AS scope,
 COALESCE(f.amanah_name,a.amanah_name) AS amanah_name, f.municipality_name
FROM th_src s JOIN th_header h ON h.biller=s.sadad_biller_id AND h.bill_number=s.bill_number
LEFT JOIN th_ref f ON f.entity9=s.entity9
LEFT JOIN th_parent a ON a.entity6=substr(s.entity9,1,6)
WHERE h.header_error=0 AND h.item_status='OK' AND h.issued<=(SELECT as_of_day FROM params);
-- Period cash is independent of the invoice issue cohort. Snapshot buckets are not past balances.
CREATE TEMP VIEW th_metrics AS
WITH x AS (
 SELECT l.*,issued>=start_day AND issued<end_excl AS cohort,
        bucket='SETTLED' AND recon>=start_day AND recon<end_excl AS in_cash_period
 FROM th_line l CROSS JOIN params
)
SELECT scope,entity9,gfs_code,billing_source,
 SUM(CASE WHEN cohort THEN revenue_h ELSE 0 END) AS issued_h,
 SUM(CASE WHEN in_cash_period THEN revenue_h ELSE 0 END) AS period_cash_h,
 SUM(CASE WHEN cohort AND bucket='SETTLED' THEN revenue_h ELSE 0 END) AS cohort_cash_h,
 SUM(CASE WHEN cohort AND bucket='OPEN_UNPAID' THEN revenue_h ELSE 0 END) AS open_h,
 SUM(CASE WHEN cohort AND bucket='EXPIRED_UNPAID' THEN revenue_h ELSE 0 END) AS expired_h,
 SUM(CASE WHEN cohort AND bucket='PAID_PENDING' THEN revenue_h ELSE 0 END) AS pending_h,
 SUM(CASE WHEN cohort AND bucket='AMOUNT_ONLY' THEN revenue_h ELSE 0 END) AS amount_only_h,
 SUM(CASE WHEN cohort AND bucket NOT IN ('OPEN_UNPAID','EXPIRED_UNPAID','SETTLED','PAID_PENDING','AMOUNT_ONLY')
     THEN revenue_h ELSE 0 END) AS review_h
FROM x GROUP BY scope,entity9,gfs_code,billing_source;

-- Reconciliation tests: the first query must return zero rows.
SELECT * FROM th_metrics WHERE issued_h<>cohort_cash_h+open_h+expired_h+pending_h+amount_only_h+review_h;
SELECT item_status,COUNT(*) AS invoices,SUM(gross_h) AS gross_h FROM th_header
 WHERE header_error=0 GROUP BY item_status;
SELECT scope,SUM(issued_h) AS issued_h,SUM(period_cash_h) AS period_cash_h,
 SUM(cohort_cash_h) AS cohort_cash_h,SUM(open_h) AS open_h,SUM(expired_h) AS expired_h,
 SUM(pending_h) AS pending_h,SUM(amount_only_h) AS amount_only_h,SUM(review_h) AS review_h
 FROM th_metrics GROUP BY scope;
