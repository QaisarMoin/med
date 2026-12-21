-- =============================================================================
-- MedBrinix — Production Billing Combined Migration SQL (Fresh Billing Setup)
-- Compatible with: MySQL 5.7+ and MariaDB 10.2+
-- Run ONCE on production DB via phpMyAdmin (Import / SQL tab)
--
-- IMPORTANT BEFORE RUNNING:
-- 1. Pehle poore database ka complete backup (SQL dump / snapshot) zaroor lein.
-- 2. App ki IST timezone verification ke liye production DB par ye check chalayein:
--      SELECT @@global.time_zone, NOW(), UTC_TIMESTAMP();
--    (App connection session-level '+05:30' set karta hai aur IST timestamps likhta hai,
--     phir bhi server/DB timezone verify karne ke liye upar wali query check karein.)
-- 3. MySQL 5.7 par ALTER TABLE ... ADD COLUMN IF NOT EXISTS support nahi hota,
--    isliye agar koi ALTER duplicate error de to us single line ko skip karein.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- (1) NEW BILLING TABLES (Final Schema: Phase 1 - Phase 4)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS clinic_services (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id INT NOT NULL,
    doctor_id INT NULL,                    -- NULL = common service (Endoscopy, lab etc.)
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100),                 -- consultation / procedure / lab
    default_price DECIMAL(10,2) NOT NULL DEFAULT 0,
    gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    INDEX idx_clinic (clinic_id),
    FOREIGN KEY (clinic_id) REFERENCES clinics(id),
    FOREIGN KEY (doctor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bill_sequences (
    clinic_id INT PRIMARY KEY,
    last_number INT NOT NULL DEFAULT 0,
    FOREIGN KEY (clinic_id) REFERENCES clinics(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id INT NOT NULL,
    bill_number VARCHAR(30) NOT NULL,
    patient_id INT NOT NULL,               -- patients.id (visit row)
    patient_code VARCHAR(50),
    consultation_id INT NULL,
    doctor_id INT NULL,
    referred_by VARCHAR(255) NULL,
    billed_amount DECIMAL(10,2) NOT NULL,
    gst_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    final_amount DECIMAL(10,2) NOT NULL,
    received_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    balance_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    status ENUM('PAID','PARTIAL','PENDING','CANCELLED') DEFAULT 'PENDING',
    revision_count INT NOT NULL DEFAULT 0,
    revised_at DATETIME NULL,
    revised_by INT NULL,
    bill_type ENUM('OPD','SERVICE') NOT NULL DEFAULT 'SERVICE',
    opd_patient_id INT NULL,
    idempotency_key VARCHAR(64) NULL,
    created_by INT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_clinic_bill (clinic_id, bill_number),
    UNIQUE KEY uq_bills_opd_patient (opd_patient_id),
    UNIQUE KEY uq_clinic_idempotency (clinic_id, idempotency_key),
    INDEX idx_clinic_date (clinic_id, created_at),
    INDEX idx_clinic_patient_code (clinic_id, patient_code),
    INDEX idx_patient (patient_id),
    FOREIGN KEY (clinic_id) REFERENCES clinics(id),
    FOREIGN KEY (patient_id) REFERENCES patients(id),
    FOREIGN KEY (doctor_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bill_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,
    service_id INT NULL,
    doctor_id INT NULL,                    -- is line ka doctor (doctor-wise revenue report ke liye)
    service_name VARCHAR(255) NOT NULL,    -- snapshot
    qty INT NOT NULL DEFAULT 1,
    price DECIMAL(10,2) NOT NULL,
    discount DECIMAL(10,2) NOT NULL DEFAULT 0,
    net_price DECIMAL(10,2) NOT NULL,
    gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
    gst_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES clinic_services(id) ON DELETE SET NULL,
    FOREIGN KEY (doctor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bill_payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id INT NOT NULL,
    mode ENUM('CASH','UPI','CARD','OTHER') NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    reference_no VARCHAR(100) NULL,
    paid_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    received_by INT NOT NULL,
    FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
    FOREIGN KEY (received_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_audit (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id INT NOT NULL,
    entity_type ENUM('BILL', 'SERVICE') NOT NULL,
    entity_id INT NOT NULL,
    action_type ENUM(
        'BILL_CREATED',
        'PAYMENT_ADDED',
        'BILL_CANCELLED',
        'SERVICE_CREATED',
        'SERVICE_UPDATED',
        'SERVICE_DELETED',
        'BILL_REVISED',
        'ITEMS_ADDED'
    ) NOT NULL,
    user_id INT NOT NULL,
    details JSON NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_billing_audit_clinic (clinic_id),
    INDEX idx_billing_audit_entity (entity_type, entity_id),
    INDEX idx_billing_audit_date (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- (2) CLINICS TABLE: BILL PRINT HEADER SETTINGS
-- -----------------------------------------------------------------------------

-- agar ye column pehle se ho to ye line skip karo
ALTER TABLE clinics
    ADD COLUMN bill_header_image VARCHAR(255) NULL AFTER footer_image;

-- agar ye column pehle se ho to ye line skip karo
ALTER TABLE clinics
    ADD COLUMN bill_header_mode ENUM('with_header','without_header') NOT NULL DEFAULT 'with_header' AFTER bill_header_image;

-- agar ye column pehle se ho to ye line skip karo
ALTER TABLE clinics
    ADD COLUMN bill_header_height INT NULL AFTER bill_header_mode;

-- -----------------------------------------------------------------------------
-- (3) PATIENTS TABLE: OPD BILL LINK COLUMN, INDEX & FOREIGN KEY
-- -----------------------------------------------------------------------------

-- agar ye column pehle se ho to ye line skip karo
ALTER TABLE patients
    ADD COLUMN opd_bill_id INT NULL AFTER consultation_fees;

-- agar ye column/index pehle se ho to ye line skip karo
ALTER TABLE patients
    ADD INDEX idx_patients_opd_bill (opd_bill_id);

-- agar ye column/FK pehle se ho to ye line skip karo
ALTER TABLE patients
    ADD CONSTRAINT fk_patients_opd_bill
    FOREIGN KEY (opd_bill_id) REFERENCES bills(id) ON DELETE SET NULL;

