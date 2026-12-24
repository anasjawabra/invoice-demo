-- Run after the fixture and Tahseel_reference.sql. A failed assertion raises CHECK constraint failed.
CREATE TEMP TABLE acceptance_test(test_name TEXT,pass INTEGER NOT NULL CHECK(pass=1));
INSERT INTO acceptance_test SELECT 'head count',count(*)=11 FROM th_header;
INSERT INTO acceptance_test SELECT 'one header A',count(*)=1 AND sum(gross_h)=12500 FROM th_header WHERE bill_number='A';
INSERT INTO acceptance_test SELECT 'do not merge repeated subscriptions',count(*)=2 FROM th_sadad_candidates WHERE sadad_match='MULTIPLE_BILLS';
INSERT INTO acceptance_test SELECT 'keep equal lines',sum(revenue_h)=400 AND count(*)=2 FROM th_line WHERE bill_number='K';
INSERT INTO acceptance_test SELECT 'unknown beneficiary isolated',sum(revenue_h)=1000 FROM th_line WHERE scope='HOLD_NAME';
INSERT INTO acceptance_test SELECT 'tax identified under 019',sum(revenue_h)=1500 FROM th_line WHERE scope='VAT019';
INSERT INTO acceptance_test SELECT 'two allocation exceptions',count(*)=2 FROM th_header WHERE item_status<>'OK';
INSERT INTO acceptance_test SELECT 'partial payment review',count(*)=1 FROM th_header WHERE bill_number='I' AND bucket='CHECK_AMOUNT';
INSERT INTO acceptance_test SELECT 'not auto-cancelled',count(*)=1 FROM th_header WHERE bill_number='E' AND bucket='OPEN_UNPAID' AND cancel_window='SHORT';
INSERT INTO acceptance_test SELECT 'cash vs cohort',sum(period_cash_h)=2000 AND sum(cohort_cash_h)=10000 AND sum(open_h)=1150 AND sum(expired_h)=4000 AND sum(pending_h)=500 AND sum(amount_only_h)=100 AND sum(review_h)=1200 AND sum(issued_h)=16950 FROM th_metrics WHERE scope IN ('MUNICIPAL','AMANAH_ONLY');
SELECT * FROM acceptance_test;
