-- =======================================================
-- Migration: Add clinic billing & services tables
-- Tables: clinic_services, bill_sequences, bills, bill_items, bill_payments
-- Date: 2026-12-08
-- =======================================================

CREATE TABLE IF NOT EXISTS clinic_services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  clinic_id INT NOT NULL,
  doctor_id INT NULL,                    -- NULL = common service (Endoscopy, lab etc.)
  name VARCHAR(255) NOT NULL,
  category VARCHAR(100),                 -- consultation / procedure / lab
  priority ENUM('none','1-High','2-Medium','3-Low') NOT NULL DEFAULT 'none',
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
  created_by INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_clinic_bill (clinic_id, bill_number),
  INDEX idx_clinic_date (clinic_id, created_at),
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

