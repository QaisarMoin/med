-- ==========================================================
-- MedBrainix Progressive Prescription Schema & Migrations
-- ==========================================================

USE audio_doctor;

-- 1. Add Header and Footer image paths to clinics table
ALTER TABLE clinics 
ADD COLUMN IF NOT EXISTS header_image VARCHAR(500) NULL AFTER logo,
ADD COLUMN IF NOT EXISTS footer_image VARCHAR(500) NULL AFTER header_image;

-- 1b. Add Cancellation Status for Advice and Follow-Up to consultations
ALTER TABLE consultations
ADD COLUMN IF NOT EXISTS doctor_advice_status ENUM('ACTIVE', 'CANCELLED') DEFAULT 'ACTIVE' AFTER doctor_advice,
ADD COLUMN IF NOT EXISTS follow_up_status ENUM('ACTIVE', 'CANCELLED') DEFAULT 'ACTIVE' AFTER follow_up_instructions;

-- 2. Prescription Version History Table
CREATE TABLE IF NOT EXISTS prescription_versions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    consultation_id INT NOT NULL,
    patient_id INT NOT NULL,
    doctor_id INT NOT NULL,
    version_number INT NOT NULL DEFAULT 1,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE CASCADE,
    FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
    INDEX idx_pv_consultation (consultation_id),
    INDEX idx_pv_patient (patient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Normalized Prescription Medicines Table (Sequence Invariant & Versioned)
CREATE TABLE IF NOT EXISTS prescription_medicines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    consultation_id INT NOT NULL,
    display_order INT NOT NULL DEFAULT 1,
    name VARCHAR(255) NOT NULL,
    dosage VARCHAR(100) NULL,
    timing_json JSON NULL,
    duration VARCHAR(100) NULL,
    food_relation VARCHAR(100) NULL,
    instructions TEXT NULL,
    status ENUM('ACTIVE', 'CANCELLED', 'COMPLETED') DEFAULT 'ACTIVE',
    version_added INT DEFAULT 1,
    version_modified INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE CASCADE,
    INDEX idx_pm_consultation (consultation_id),
    INDEX idx_pm_status (status),
    INDEX idx_pm_order (consultation_id, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Normalized Prescription Tests Table
CREATE TABLE IF NOT EXISTS prescription_tests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    consultation_id INT NOT NULL,
    display_order INT NOT NULL DEFAULT 1,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) DEFAULT 'General',
    status ENUM('ACTIVE', 'CANCELLED') DEFAULT 'ACTIVE',
    version_added INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (consultation_id) REFERENCES consultations(id) ON DELETE CASCADE,
    INDEX idx_pt_consultation (consultation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
