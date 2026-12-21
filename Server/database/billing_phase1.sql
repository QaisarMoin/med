-- =============================================================================
-- Billing Phase 1 Migration (MySQL 5.7 & MariaDB compatible)
-- Run manually in phpMyAdmin if not using Node migration script.
--
-- RULES:
--   - Sirf ALTER / CREATE INDEX / safe backfill UPDATE (koi DELETE nahi hai).
--   - MySQL 5.7 compatibility ke liye "IF NOT EXISTS" avoid kiya gaya hai.
--   - NOTE: Agar koi column/index/constraint pehle se exist karta ho
--     (Duplicate column / Duplicate key error aaye), to us specific line ko
--     skip karke aage ki queries run karein.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. `bills` table: revision tracking, bill_type, OPD link & idempotency_key
--    (Agar column pehle se ho to ye line skip karo)
-- -----------------------------------------------------------------------------
ALTER TABLE bills ADD COLUMN revision_count INT NOT NULL DEFAULT 0 AFTER status;
ALTER TABLE bills ADD COLUMN revised_at DATETIME NULL AFTER revision_count;
ALTER TABLE bills ADD COLUMN revised_by INT NULL AFTER revised_at;
ALTER TABLE bills ADD COLUMN bill_type ENUM('OPD','SERVICE') NOT NULL DEFAULT 'SERVICE' AFTER revised_by;
ALTER TABLE bills ADD COLUMN opd_patient_id INT NULL AFTER bill_type;
ALTER TABLE bills ADD COLUMN idempotency_key VARCHAR(64) NULL AFTER opd_patient_id;

-- Indexes on `bills` (Agar index pehle se ho to ye line skip karo)
CREATE UNIQUE INDEX uq_bills_opd_patient ON bills (opd_patient_id);
CREATE UNIQUE INDEX uq_clinic_idempotency ON bills (clinic_id, idempotency_key);
CREATE INDEX idx_clinic_patient_code ON bills (clinic_id, patient_code);

-- -----------------------------------------------------------------------------
-- 2. `bill_items` table: GST snapshot columns & backfill
--    (Agar column pehle se ho to ye line skip karo)
-- -----------------------------------------------------------------------------
ALTER TABLE bill_items ADD COLUMN gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER net_price;
ALTER TABLE bill_items ADD COLUMN gst_amount DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER gst_percent;

-- Purane bill_items rows ke liye GST snapshot backfill (sirf un rows ke liye jahan abhi 0 hai)
UPDATE bill_items bi
JOIN clinic_services cs ON bi.service_id = cs.id
SET bi.gst_percent = COALESCE(cs.gst_percent, 0),
    bi.gst_amount = ROUND(bi.net_price * COALESCE(cs.gst_percent, 0) / 100, 2)
WHERE bi.service_id IS NOT NULL
  AND bi.gst_percent = 0
  AND bi.gst_amount = 0
  AND COALESCE(cs.gst_percent, 0) > 0;

-- -----------------------------------------------------------------------------
-- 3. `billing_audit` table: extend action_type ENUM
-- -----------------------------------------------------------------------------
ALTER TABLE billing_audit
  MODIFY COLUMN action_type ENUM(
    'BILL_CREATED',
    'PAYMENT_ADDED',
    'BILL_CANCELLED',
    'SERVICE_CREATED',
    'SERVICE_UPDATED',
    'SERVICE_DELETED',
    'BILL_REVISED',
    'ITEMS_ADDED'
  ) NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. `patients` table: OPD bill reference link
--    (Agar column/index/constraint pehle se ho to ye line skip karo)
-- -----------------------------------------------------------------------------
ALTER TABLE patients ADD COLUMN opd_bill_id INT NULL;
CREATE INDEX idx_patients_opd_bill ON patients (opd_bill_id);
ALTER TABLE patients
  ADD CONSTRAINT fk_patients_opd_bill
  FOREIGN KEY (opd_bill_id) REFERENCES bills(id) ON DELETE SET NULL;

