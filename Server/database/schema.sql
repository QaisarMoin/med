-- -- MedBrainix Database Schema
-- -- MySQL Database Setup Script

-- -- Create database if it doesn't exist
-- CREATE DATABASE IF NOT EXISTS audio_doctor 
-- CHARACTER SET utf8mb4 
-- COLLATE utf8mb4_unicode_ci;

-- -- Use the database
-- USE audio_doctor;

-- -- Drop tables if they exist (for fresh setup)
-- DROP TABLE IF EXISTS consultation_audit;
-- DROP TABLE IF EXISTS ai_extraction_audit;
-- DROP TABLE IF EXISTS consultations;
-- DROP TABLE IF EXISTS patients;
-- DROP TABLE IF EXISTS users;

-- -- Users table for authentication
-- CREATE TABLE users (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     name VARCHAR(255) NOT NULL,
--     email VARCHAR(255) UNIQUE NOT NULL,
--     gender VARCHAR(20) NULL,
--     organization_name VARCHAR(255) NULL,
--     password VARCHAR(255) NOT NULL,
--     status ENUM('active', 'inactive') DEFAULT 'active',
--     google_id VARCHAR(255) UNIQUE NULL,
--     profile_picture VARCHAR(500) NULL,
--     email_verified BOOLEAN DEFAULT FALSE,
--     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
--     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
--     INDEX idx_user_email (email),
--     INDEX idx_user_google_id (google_id),
--     INDEX idx_user_status (status)
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -- Patients table
-- CREATE TABLE patients (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     name VARCHAR(100) NOT NULL,
--     age INT NOT NULL CHECK (age >= 0 AND age <= 150),
--     gender ENUM('male', 'female', 'other') NOT NULL,
--     phone VARCHAR(20),
--     email VARCHAR(100),
--     address TEXT,
--     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
--     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
--     INDEX idx_patient_name (name),
--     INDEX idx_patient_phone (phone),
--     INDEX idx_patient_email (email)
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -- Consultations table
-- CREATE TABLE consultations (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     patient_id INT NOT NULL,
    
--     -- Receptionist data (read-only for doctors)
--     chief_complaint TEXT NOT NULL,
--     history TEXT,
--     vitals JSON,  -- {weightKg, bloodPressure, temperature, etc.}
    
--     -- Doctor consultation data
--     diagnosis_provisional TEXT,
--     diagnosis_notes TEXT,
--     tests_recommended JSON,  -- Array of test objects with categories
--     medications JSON,  -- Detailed medicine objects with dosage, timing, etc.
--     doctor_advice TEXT,
--     follow_up_days VARCHAR(100) DEFAULT '0',
--     follow_up_instructions TEXT,
    
--     -- Voice and AI data
--     voice_transcript TEXT,
--     ai_analysis JSON,   -- Structured AI extraction results
    
--     -- Metadata
--     doctor_id INT,
--     status ENUM('active', 'completed') DEFAULT 'active',
--     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
--     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
--     FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
--     INDEX idx_consultation_patient (patient_id),
--     INDEX idx_consultation_doctor (doctor_id),
--     INDEX idx_consultation_date (created_at),
--     INDEX idx_consultation_status (status)
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -- Consultation Audit Table (immutable audit trail)
-- CREATE TABLE consultation_audit (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     consultation_id INT,
--     doctor_id INT NOT NULL,
--     action_type ENUM('CONSULTATION_CREATED', 'CONSULTATION_UPDATED', 'AI_DATA_APPLIED') NOT NULL,
--     voice_transcript_raw TEXT,
--     ai_analysis_raw JSON,
--     final_data_json JSON,
--     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
--     INDEX idx_audit_consultation (consultation_id),
--     INDEX idx_audit_doctor (doctor_id),
--     INDEX idx_audit_date (created_at)
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -- AI Extraction Audit Table (for tracking AI usage)
-- CREATE TABLE ai_extraction_audit (
--     id INT AUTO_INCREMENT PRIMARY KEY,
--     doctor_id INT NOT NULL,
--     transcript_raw TEXT NOT NULL,
--     ai_response_raw JSON,
--     extraction_success BOOLEAN DEFAULT FALSE,
--     error_message TEXT,
--     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
--     INDEX idx_ai_audit_doctor (doctor_id),
--     INDEX idx_ai_audit_date (created_at),
--     INDEX idx_ai_audit_success (extraction_success)
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -- Insert sample data for testing
-- INSERT INTO patients (name, age, gender, phone, email, address) VALUES
-- ('John Doe', 35, 'male', '+1234567890', 'john.doe@email.com', '123 Main St, City, State'),
-- ('Jane Smith', 28, 'female', '+0987654321', 'jane.smith@email.com', '456 Oak Ave, City, State'),
-- ('Robert Johnson', 45, 'male', '+1122334455', NULL, '789 Pine Rd, City, State');

-- -- Insert sample consultations
-- INSERT INTO consultations (
--     patient_id, chief_complaint, history, vitals,
--     diagnosis_provisional, diagnosis_notes, tests_recommended, medications, 
--     doctor_advice, follow_up_days, follow_up_instructions,
--     voice_transcript, ai_analysis, status
-- ) VALUES 
-- (1, 'Persistent headache for 3 days', 'Patient reports headache since 3 days, no history of migraines', 
-- '{"weightKg": 70, "bloodPressure": "120/80", "temperature": "98.6°F"}',
-- 'Tension headache', 'Patient shows signs of stress-related muscle tension in neck and shoulders',
-- '[{"name": "CBC", "category": "blood"}, {"name": "CT Scan Head", "category": "imaging"}]',
-- '[{"name": "Paracetamol 650mg", "dosage": "650mg", "timing": {"morning": true, "afternoon": true, "evening": true}, "foodRelation": "afterFood", "duration": "5 days"}]',
-- 'Rest and stress management techniques', 7, 'Follow up if headache persists or worsens',
-- 'Patient complains of persistent headache for three days...', '{"diagnosis": "Tension headache", "severity": "mild"}',
-- 'completed'),

-- (2, 'Fever and sore throat', 'Fever since yesterday, throat pain while swallowing', 
-- '{"weightKg": 60, "bloodPressure": "110/70", "temperature": "101.2°F"}',
-- 'Upper respiratory tract infection', 'Throat appears red and inflamed, tonsils slightly swollen',
-- '[{"name": "Throat Swab Culture", "category": "laboratory"}, {"name": "Complete Blood Count", "category": "blood"}]',
-- '[{"name": "Ibuprofen 400mg", "dosage": "400mg", "timing": {"morning": true, "afternoon": true, "evening": true}, "foodRelation": "afterFood", "duration": "3 days"}, {"name": "Azithromycin 500mg", "dosage": "500mg", "timing": {"morning": true}, "foodRelation": "beforeFood", "duration": "3 days"}]',
-- 'Warm salt water gargles, stay hydrated', 5, 'Follow up if fever persists beyond 3 days',
-- 'Patient has fever and throat pain...', '{"diagnosis": "Upper respiratory infection", "severity": "moderate"}',
-- 'completed');

-- -- Show table structure
-- DESCRIBE patients;
-- DESCRIBE consultations;

-- -- Show sample data
-- SELECT * FROM patients;
-- SELECT * FROM consultations;




-----------------------------NEW SCHEMA-------------------------------

-- =========================================
-- MedBrainix - FINAL DATABASE SCHEMA
-- =========================================

DROP DATABASE IF EXISTS audio_doctor;
CREATE DATABASE audio_doctor
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE audio_doctor;

-- =========================================
-- USERS
-- =========================================

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,

    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    gender VARCHAR(20),

    organization_name VARCHAR(255),

    password VARCHAR(255) NOT NULL,

    role ENUM('doctor','receptionist','admin') DEFAULT 'doctor',

    mobile_number BIGINT NULL,

    google_id VARCHAR(255) UNIQUE,
    profile_picture VARCHAR(500),

    email_verified BOOLEAN DEFAULT FALSE,

    clinic_id INT NULL,

    tutorial_completed BOOLEAN DEFAULT FALSE,
    consultation_accepted BOOLEAN DEFAULT FALSE,

    status ENUM('active','inactive') DEFAULT 'active',
    billing_status ENUM('active', 'suspended_by_plan') DEFAULT 'active',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_user_email (email),
    INDEX idx_user_google (google_id),
    INDEX idx_user_role (role)
);

-- =========================================
-- CLINICS
-- =========================================
CREATE TABLE clinics (

    id INT AUTO_INCREMENT PRIMARY KEY,

    name VARCHAR(255) NOT NULL,
    logo VARCHAR(500),
    header_image VARCHAR(500),
    footer_image VARCHAR(500),
    bill_header_image VARCHAR(255) NULL,
    bill_header_mode ENUM('with_header','without_header') NOT NULL DEFAULT 'with_header',
    bill_header_height INT NULL,
    show_self_reg_qr_on_rx TINYINT(1) NOT NULL DEFAULT 0,
    show_history_portal_qr_on_rx TINYINT(1) NOT NULL DEFAULT 0,
    email_notifications_enabled TINYINT(1) NOT NULL DEFAULT 1,
    whatsapp_notifications_enabled TINYINT(1) NOT NULL DEFAULT 1,
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    pincode VARCHAR(20),
    country VARCHAR(100),
    phone VARCHAR(20),
    email VARCHAR(255),
    email_password VARCHAR(255),
    website VARCHAR(255),
    opening_time TIME,
    closing_time TIME,
    working_days VARCHAR(100) DEFAULT 'Mon,Tue,Wed,Thu,Fri,Sat',
    appointment_duration INT DEFAULT 15,
    consultation_fees INT DEFAULT 500,
    prescription_template VARCHAR(50) DEFAULT 'PrintPrescription',
    primary_color VARCHAR(20) DEFAULT '#2b6cb0',
    secondary_color VARCHAR(20) DEFAULT '#2d3748',
    sidebar_heading VARCHAR(255) DEFAULT 'उपचार',
    sidebar_points LONGTEXT DEFAULT NULL,
    preprinted_sidebar_position VARCHAR(10) DEFAULT 'left',
    preprinted_header_height INT DEFAULT 56,
    preprinted_footer_height INT DEFAULT 30,

    doctor_id INT NOT NULL,
    trial_start_date DATETIME NULL,
    trial_end_date DATETIME NULL,
    subscription_status ENUM('trial', 'active', 'expired') DEFAULT 'trial',
    subscription_end_date DATETIME NULL,
    plan_type VARCHAR(50) DEFAULT 'trial',
    billing_cycle ENUM('monthly', 'yearly') NULL,
    extra_doctors INT DEFAULT 0,
    last_payment_amount DECIMAL(10, 2) DEFAULT 0.00,
    last_payment_date TIMESTAMP NULL DEFAULT NULL,

    card_holder_name VARCHAR(255) NULL,
    card_number VARCHAR(255) NULL,
    card_expiry VARCHAR(10) NULL,
    card_cvv VARCHAR(10) NULL,
    auto_renew BOOLEAN DEFAULT TRUE,
    target_plan_type VARCHAR(50) DEFAULT 'single',
    target_billing_cycle VARCHAR(20) DEFAULT 'monthly',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (doctor_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- Link users to clinic
ALTER TABLE users
ADD CONSTRAINT fk_users_clinic
FOREIGN KEY (clinic_id)
REFERENCES clinics(id)
ON DELETE SET NULL;


-- =========================================
-- DOCTOR PROFILES
-- =========================================

CREATE TABLE doctor_profiles (

    id INT AUTO_INCREMENT PRIMARY KEY,

    user_id INT NOT NULL UNIQUE,

    designation VARCHAR(255),
    degree VARCHAR(255),
    registration_number VARCHAR(100),

    signature VARCHAR(255),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- =========================================
-- PATIENTS (PHI is encrypted at rest using AES-256)
-- =========================================
CREATE TABLE patients (

    id INT AUTO_INCREMENT PRIMARY KEY,

    name TEXT NOT NULL, -- Encrypted AES-256

    age INT CHECK (age >= 0 AND age <= 150),

    gender ENUM('male','female','other'),

    phone TEXT, -- Encrypted AES-256
    email TEXT, -- Encrypted AES-256

    address TEXT, -- Encrypted AES-256

    clinic_id INT,
    doctor_id INT,

    status ENUM(
        'in',
        'in progress',
        'hold',
        'completed',
        'cancelled',
        'historical',
        'scheduled'
    ) DEFAULT 'in',
    vital_status ENUM('normal', 'urgent', 'critical') NOT NULL DEFAULT 'normal',
    visit_type ENUM('new', 'revisit') DEFAULT 'new',

    queue_entered_at DATETIME NULL,
    consultation_fees DECIMAL(10,2) DEFAULT NULL,
    opd_bill_id INT NULL,
    reminder_2hr_sent TINYINT(1) DEFAULT 0,
    registered_by INT DEFAULT NULL,
    consent_given BOOLEAN DEFAULT FALSE,
    chief_complaint TEXT DEFAULT NULL,
    history TEXT DEFAULT NULL,
    date_of_birth DATE DEFAULT NULL,
    appointment_date DATE DEFAULT NULL,
    phone_hash VARCHAR(64) DEFAULT NULL,
    patient_code VARCHAR(50) DEFAULT NULL,
    reports LONGTEXT DEFAULT NULL,
    birth_history LONGTEXT DEFAULT NULL,
    previous_visit_date DATE DEFAULT NULL,
    patient_clinic_type VARCHAR(100) DEFAULT NULL,
    head_circumference_cm DECIMAL(5,2) DEFAULT NULL,
    hc_z_score DECIMAL(5,2) DEFAULT NULL,
    height_cm DECIMAL(5,2) DEFAULT NULL,
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    deleted_at DATETIME DEFAULT NULL,
    deleted_by INT DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (clinic_id)
        REFERENCES clinics(id)
        ON DELETE CASCADE,

    FOREIGN KEY (doctor_id)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (registered_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (deleted_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_patient_status (status),
    INDEX idx_patient_queue (queue_entered_at),
    INDEX idx_patient_registered_by (registered_by),
    INDEX idx_combined_queue (clinic_id, queue_entered_at, created_at, status),
    INDEX idx_created_at (created_at),
    INDEX idx_patient_phone_hash (phone_hash),
    INDEX idx_patient_code (patient_code),
    INDEX idx_patient_clinic_appt (clinic_id, appointment_date, status),
    INDEX idx_patients_clinic_deleted (clinic_id, is_deleted),
    INDEX idx_patients_code_deleted (patient_code, is_deleted),
    INDEX idx_patients_opd_bill (opd_bill_id)
);

-- =========================================
-- CONSULTATIONS
-- =========================================
-- DESIGN: One row per patient visit (append-only history).
--
-- HOW IT WORKS:
--   1. When a patient is first registered (patient.service.js::createPatient),
--      a NEW consultation row is always INSERTed with the chief_complaint and fees.
--   2. When the receptionist updates vitals (patient.service.js::updateVitals),
--      the CURRENT active row for today is updated with the vitals JSON.
--   3. When the doctor saves their diagnosis (consultation.service.js::saveConsultation),
--      it UPSERTs within the SAME DAY (same DATE(created_at) = CURDATE()):
--        - If no change  → no-op (returns existing row with _action: 'no_changes')
--        - If changes    → UPDATE the existing today row
--        - If new day    → INSERT a brand-new row (preserving the old one as history)
--
-- RESULT: Every distinct calendar day of visit produces exactly ONE consultation row.
--         All rows are kept permanently — doctors can browse the full visit history.
--
-- HISTORY API: GET /consultation/:patientId returns all rows, paginated, newest first.
--
-- =========================================

CREATE TABLE consultations (

    id INT AUTO_INCREMENT PRIMARY KEY,

    patient_id INT NOT NULL,

    chief_complaint TEXT NOT NULL,
    history TEXT,

    vitals JSON,  -- { bp, pulse_rate, temperature, spo2, sugar, weight }

    diagnosis_provisional TEXT,
    diagnosis_notes TEXT,
    development_history TEXT DEFAULT NULL,
    examination TEXT DEFAULT NULL,

    tests_recommended JSON,   -- Array of { name, category }
    medications JSON,         -- Array of { name, dosage, timing, foodRelation, duration }

    doctor_advice TEXT,
    doctor_advice_status ENUM('ACTIVE','CANCELLED') DEFAULT 'ACTIVE',

    follow_up_days VARCHAR(100) DEFAULT '0',
    follow_up_value INT DEFAULT NULL,
    follow_up_unit ENUM('days','weeks','months') DEFAULT NULL,
    follow_up_date DATE DEFAULT NULL,
    follow_up_reminder_sent TINYINT(1) NOT NULL DEFAULT 0,
    follow_up_instructions TEXT,
    follow_up_status ENUM('ACTIVE','CANCELLED') DEFAULT 'ACTIVE',

    voice_transcript TEXT,

    ai_analysis JSON,

    doctor_id INT,

    status ENUM('active','completed')
        DEFAULT 'active',
    consultation_fees DECIMAL(10,2) DEFAULT NULL,
    height_cm DECIMAL(5,2) DEFAULT NULL,
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    deleted_at DATETIME DEFAULT NULL,
    deleted_by INT DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (patient_id)
        REFERENCES patients(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (deleted_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    INDEX idx_consultation_patient (patient_id),
    INDEX idx_consultation_doctor (doctor_id),
    INDEX idx_consultation_date (created_at),
    INDEX idx_consultation_status (status),
    -- Composite index for history queries: patient sorted by newest visit first
    INDEX idx_consultation_history (patient_id, created_at DESC),
    INDEX idx_consultations_patient_deleted (patient_id, is_deleted),
    INDEX idx_consultations_followup_reminder (follow_up_date, follow_up_reminder_sent, follow_up_status)
);

-- =========================================
-- CONSULTATION AUDIT
-- =========================================

CREATE TABLE consultation_audit (

    id INT AUTO_INCREMENT PRIMARY KEY,

    consultation_id INT,

    doctor_id INT NOT NULL,

    action_type ENUM(
        'CONSULTATION_CREATED',
        'CONSULTATION_UPDATED',
        'AI_DATA_APPLIED'
    ) NOT NULL,

    voice_transcript_raw TEXT,

    ai_analysis_raw JSON,

    final_data_json JSON,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_audit_consultation (consultation_id),
    INDEX idx_audit_doctor (doctor_id),
    INDEX idx_audit_date (created_at)
);

-- =========================================
-- AI EXTRACTION AUDIT
-- =========================================

CREATE TABLE ai_extraction_audit (

    id INT AUTO_INCREMENT PRIMARY KEY,

    doctor_id INT NOT NULL,

    transcript_raw TEXT NOT NULL,

    ai_response_raw JSON,

    extraction_success BOOLEAN DEFAULT FALSE,

    error_message TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_ai_audit_doctor (doctor_id),
    INDEX idx_ai_audit_date (created_at),
    INDEX idx_ai_audit_success (extraction_success)
);

-- =========================================
-- PATIENT ACCESS AUDIT (HIPAA Compliance)
-- =========================================

CREATE TABLE patient_audit (
    id INT AUTO_INCREMENT PRIMARY KEY,
    patient_id VARCHAR(500), -- Supports single ID or stringified array [1,2,3] for legacy LIST_VIEWED logs
    target_patient_id INT DEFAULT NULL, -- Typed FK link for single-patient / per-ID DELETED & RESTORED audit queries
    user_id INT NOT NULL,
    action_type ENUM('VIEWED', 'LIST_VIEWED', 'CREATED', 'UPDATED', 'DELETED', 'RESTORED') NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (target_patient_id) REFERENCES patients(id) ON DELETE SET NULL,
    INDEX idx_patient_audit_patient (patient_id),
    INDEX idx_audit_target_patient (target_patient_id),
    INDEX idx_patient_audit_user (user_id),
    INDEX idx_patient_audit_date (created_at)
);

-- =========================================
-- PATIENT HISTORY PORTAL AUTH
-- =========================================

CREATE TABLE IF NOT EXISTS patient_portal_auth (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id INT NOT NULL,
    patient_code VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) DEFAULT NULL,
    password_encrypted TEXT DEFAULT NULL,
    otp_hash VARCHAR(255) DEFAULT NULL,
    otp_expires_at DATETIME DEFAULT NULL,
    otp_attempts INT DEFAULT 0,
    last_login_at DATETIME DEFAULT NULL,
    updated_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_clinic_patient_code (clinic_id, patient_code),
    INDEX idx_portal_clinic (clinic_id)
);

-- =========================================
-- SUBSCRIPTION HISTORY
-- =========================================

CREATE TABLE subscription_history (

    id INT AUTO_INCREMENT PRIMARY KEY,

    clinic_id INT NOT NULL,

    plan VARCHAR(100) NOT NULL,

    payment_id VARCHAR(100) DEFAULT NULL,
    payment_method VARCHAR(50) DEFAULT NULL,
    payment_email VARCHAR(100) DEFAULT NULL,
    payment_contact VARCHAR(20) DEFAULT NULL,

    amount_paid DECIMAL(10, 2) NOT NULL,

    status ENUM('paid','pending','failed') DEFAULT 'paid',

    type ENUM('NEW', 'UPGRADE', 'ADD_DOCTOR', 'RENEWAL') NOT NULL DEFAULT 'NEW',

    extra_doctors_count INT DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (clinic_id)
        REFERENCES clinics(id)
        ON DELETE CASCADE,

    INDEX idx_subscription_clinic (clinic_id),
    INDEX idx_subscription_date (created_at)
);

-- =========================================
-- DEMO REQUESTS (from Landing Page)
-- =========================================

CREATE TABLE demo_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    clinic_name VARCHAR(255) NOT NULL,
    team_size VARCHAR(50),
    message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_demo_email (email),
    INDEX idx_demo_date (created_at)
);

-- =========================================
-- CLINIC MEDICINES
-- =========================================

CREATE TABLE clinic_medicines (

    id INT AUTO_INCREMENT PRIMARY KEY,

    clinic_id INT NOT NULL,
    user_id INT NOT NULL,

    name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255) NOT NULL DEFAULT '',

    medicine_type ENUM(
        'Tablet',
        'Syrup',
        'Injection',
        'Capsule',
        'Ointment',
        'Drops',
        'Powder',
        'Inhaler',
        'Other'
    ) DEFAULT 'Tablet',

    strength VARCHAR(100) DEFAULT NULL,

    category ENUM(
        'OTC',
        'Prescription Required'
    ) DEFAULT 'Prescription Required',

    manufacturer VARCHAR(255) DEFAULT NULL,

    default_dosage VARCHAR(255),

    default_duration VARCHAR(100),

    default_food_relation ENUM(
        'Before Food',
        'After Food',
        'With Food',
        'No Relation'
    ) DEFAULT 'After Food',

    default_instructions TEXT DEFAULT NULL,

    is_active BOOLEAN DEFAULT TRUE,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (clinic_id)
        REFERENCES clinics(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_clinic_medicines_clinic (clinic_id),
    INDEX idx_clinic_medicines_name (name),
    INDEX idx_clinic_medicines_generic (clinic_id, generic_name)
);

-- =========================================
-- CLINIC TESTS
-- =========================================

CREATE TABLE clinic_tests (

    id INT AUTO_INCREMENT PRIMARY KEY,

    clinic_id INT NOT NULL,
    user_id INT NOT NULL,

    name VARCHAR(255) NOT NULL,

    category VARCHAR(100) DEFAULT 'Blood',

    is_active BOOLEAN DEFAULT TRUE,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (clinic_id)
        REFERENCES clinics(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_clinic_tests_clinic (clinic_id),
    INDEX idx_clinic_tests_name (name)
);

-- =========================================
-- SAMPLE DATA
-- =========================================

INSERT INTO users
(name,email,password,role)
VALUES
('Dr Qaisar','qaisar@test.com','123456','doctor'),
('Receptionist','reception@test.com','123456','receptionist');


INSERT INTO clinics
(name,address,phone,doctor_id)
VALUES
('City Care Clinic','Main Road','9999999999',1);


UPDATE users
SET clinic_id = 1
WHERE id = 1;


INSERT INTO patients
(name,age,gender,phone,clinic_id,doctor_id)
VALUES
('John Doe',35,'male','9991112222',1,1),
('Jane Smith',28,'female','8881113333',1,1);

-- =========================================
-- FEEDBACK
-- =========================================

CREATE TABLE IF NOT EXISTS feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id INT NOT NULL,
    user_id INT NOT NULL,
    user_role ENUM('admin','doctor','receptionist') NOT NULL,
    rating INT CHECK (rating BETWEEN 1 AND 5),
    category VARCHAR(100),
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_feedback_clinic (clinic_id),
    INDEX idx_feedback_date (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================
-- PATIENT BILLING & CLINIC SERVICES
-- =========================================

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

ALTER TABLE patients
    ADD CONSTRAINT fk_patients_opd_bill
    FOREIGN KEY (opd_bill_id) REFERENCES bills(id) ON DELETE SET NULL;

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




-- =========================================
-- MIGRATION: Add Consultation History Index
-- (Run this on EXISTING databases — safe to run multiple times)
-- =========================================
-- This index speeds up the Consultation History API (GET /consultation/:patientId)
-- by allowing MySQL to efficiently sort consultations by patient + date without a full scan.
--
-- To apply on an existing DB, run:
--   ALTER TABLE consultations
--     ADD INDEX IF NOT EXISTS idx_consultation_history (patient_id, created_at);
--
-- Note: MySQL 5.7 does not support IF NOT EXISTS on ALTER TABLE ADD INDEX.
-- Use the following safe wrapper instead:
--
-- SET @exist := (SELECT COUNT(*) FROM information_schema.statistics
--               WHERE table_schema = DATABASE()
--               AND table_name = 'consultations'
--               AND index_name = 'idx_consultation_history');
-- SET @sql := IF(@exist = 0,
--   'ALTER TABLE consultations ADD INDEX idx_consultation_history (patient_id, created_at)',
--   'SELECT ''Index already exists''');
-- PREPARE stmt FROM @sql;
-- EXECUTE stmt;
-- DEALLOCATE PREPARE stmt;
