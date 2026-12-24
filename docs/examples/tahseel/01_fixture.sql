-- Synthetic acceptance fixture. Run BEFORE Tahseel_reference.sql in a fresh SQLite connection.
-- All test identifiers are invented. One unit = one halala.
CREATE TEMP TABLE params(start_day TEXT,end_excl TEXT,as_of_day TEXT,short_days INTEGER,long_days INTEGER);
INSERT INTO params VALUES('2026-09-01','2026-10-01','2026-12-17',42,3600);
CREATE TEMP TABLE finance_ref(entity9 TEXT,amanah_name TEXT,municipality_name TEXT);
INSERT INTO finance_ref VALUES('019004001','Test Riyadh','Test municipality'),('019017001','Test Ahsa','Test municipality');
CREATE TEMP TABLE tahseel_current(row_id INTEGER PRIMARY KEY,sadad_biller_id TEXT,bill_number TEXT,subscription_number TEXT,account_id TEXT,account_number TEXT,agency_id TEXT,beneficiary_government_entity TEXT,gfs_code TEXT,revenue_h INTEGER,bill_h INTEGER,collected_h INTEGER,issue_day TEXT,recon_day TEXT,cancel_day TEXT,bill_state TEXT,payment_state TEXT,sadad_number TEXT,payment_reference_number TEXT);
WITH examples(row_id,bill,sub,benef,gfs,item,face,paid,issued,recon,deadline,state,ps,txn) AS (VALUES
 (1,'A','001','019004001','1422109',10000,12500,12500,'2026-09-01','2026-10-01','2036-09-01','MA','RECON','X'),
 (2,'A','001','777013000','1421918',1000,12500,12500,'2026-09-01','2026-10-01','2036-09-01','MA','RECON','X'),
 (3,'A','001','019004001','11411',1500,12500,12500,'2026-09-01','2026-10-01','2036-09-01','MA','RECON','X'),
 (4,'B','001','019004001','1422109',2000,2000,2000,'2026-08-27','2026-09-01',NULL,'MA','RECON','Y'),
 (5,'C','003','019017000','14155',4000,4000,0,'2026-09-30',NULL,'2026-10-04','ME',NULL,NULL),
 (6,'D','004','019004001','1422109',500,500,500,'2026-09-30',NULL,'2026-10-04','MA','PAID','Z'),
 (7,'E','005','019004001','1422109',750,750,0,'2026-09-29',NULL,'2026-09-30','MA',NULL,NULL),
 (8,'F','006',NULL,NULL,NULL,450,0,'2026-09-30',NULL,NULL,'MA',NULL,NULL),
 (9,'G','007','019004001','1422109',500,800,0,'2026-09-30',NULL,NULL,'MA',NULL,NULL),
 (10,'H','008','019004001','1422109',900,900,900,'2026-09-30','2026-09-29',NULL,'MA','RECON','T'),
 (11,'I','009','019004001','1422109',300,300,100,'2026-09-30',NULL,NULL,'MA','PAID','U'),
 (12,'J','010','019004001','1422109',100,100,100,'2026-09-30',NULL,NULL,'MA',NULL,NULL),
 (13,'K','011','019004001','1422109',200,400,0,'2026-09-30',NULL,NULL,'MA',NULL,NULL),
 (14,'K','011','019004001','1422109',200,400,0,'2026-09-30',NULL,NULL,'MA',NULL,NULL)
)
INSERT INTO tahseel_current SELECT row_id,'177',bill,sub,sub,sub,'019000000000000000',
 benef||'000000000',gfs,item,face,paid,issued,recon,deadline,state,ps,txn,txn FROM examples;
