-- ==========================================================
-- MedBrainix Clinic Types Master & Selection Schema
-- Target Database: dilkeris_medbrainix (Local/Dev)
-- ==========================================================

-- Table 1: clinic_type_master (flat master data)
CREATE TABLE IF NOT EXISTS clinic_type_master (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_key VARCHAR(50) NOT NULL,
    category_label VARCHAR(100) NOT NULL,
    subtype_key VARCHAR(50) NOT NULL UNIQUE,
    subtype_label VARCHAR(100) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_category_key (category_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Data (initial master rows, idempotent with ON DUPLICATE KEY UPDATE)
INSERT INTO clinic_type_master (category_key, category_label, subtype_key, subtype_label, is_active)
VALUES
    ('general_clinic', 'General Clinic', 'general_clinic', 'General Clinic', 1),
    ('pediatric', 'Pediatric (Child)', 'pediatric_general', 'Pediatric General', 1),
    ('pediatric', 'Pediatric (Child)', 'pediatric_neurology', 'Pediatric Neurology', 1),
    ('pediatric', 'Pediatric (Child)', 'pediatric_cardiology', 'Pediatric Cardiology', 1),
    ('pediatric', 'Pediatric (Child)', 'neonatology', 'Neonatology', 1),
    ('gynae_fertility', 'Gynaecology & Fertility', 'obs_gynae', 'Obstetrics & Gynaecology', 1),
    ('gynae_fertility', 'Gynaecology & Fertility', 'ivf', 'IVF / Fertility Clinic', 1),
    ('neurology', 'Neurology (Adult)', 'general_neurology', 'General Neurology', 1),
    ('neurology', 'Neurology (Adult)', 'neurosurgery', 'Neurosurgery', 1)
ON DUPLICATE KEY UPDATE
    category_key = VALUES(category_key),
    category_label = VALUES(category_label),
    subtype_label = VALUES(subtype_label),
    is_active = VALUES(is_active);

-- Table 2: clinic_selected_types (tracks which clinic picked which type)
CREATE TABLE IF NOT EXISTS clinic_selected_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clinic_id INT(11) NOT NULL,
    type_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_clinic_type (clinic_id, type_id),
    CONSTRAINT fk_cst_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE CASCADE,
    CONSTRAINT fk_cst_type FOREIGN KEY (type_id) REFERENCES clinic_type_master(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
