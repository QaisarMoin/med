# AIDoctorAssist (MedBrainix) — Complete Self-Audit Report

**Audit Date:** 2026-12-08  
**Scope:** Soft-Delete & Admin Restore, DB Schema Cleanup & FK Hardening, Follow-Up Reminder (Phase 1 DB, Phase 2 Backend + Cron, Phase 3 Frontend + Print/History), and `Server/index.js` Cron Fix.

---

## 1. Self-Audit Checklist (Sections A–E)

### A. Phase 1 — Database Schema
| # | Check | Status | Verified Evidence |
|---|-------|--------|-------------------|
| A1 | `idx_patient_name` & `idx_patient_phone` indexes dropped on `patients` | **PASS** | `SHOW INDEX FROM patients` on `medbrainix` confirmed neither index exists (remaining: `PRIMARY`, `doctor_id`, `idx_patient_status`, `idx_patient_queue`, `idx_patient_registered_by`, `idx_combined_queue`, `idx_created_at`, `idx_patient_phone_hash`, `idx_patient_code`, `idx_patient_clinic_appt`, `idx_patients_clinic_deleted`, `idx_patients_code_deleted`, `fk_patients_deleted_by`). |
| A2 | `consultations.patient_id` FK is `ON DELETE RESTRICT` (not `CASCADE`) | **PASS** | `SHOW CREATE TABLE consultations` confirmed `CONSTRAINT fk_consultations_patient FOREIGN KEY (patient_id) REFERENCES patients (id)` (InnoDB default `ON DELETE RESTRICT`). `consultations_ibfk_1` (`ON DELETE CASCADE`) was dropped. |
| A3 | New columns (`follow_up_value INT`, `follow_up_unit ENUM('days','weeks','months')`, `follow_up_date DATE`, `follow_up_reminder_sent TINYINT(1)`) + composite index `(follow_up_date, follow_up_reminder_sent, follow_up_status)` | **PASS** | Confirmed via `SHOW CREATE TABLE consultations`: all 4 columns and `KEY idx_consultations_followup_reminder (follow_up_date, follow_up_reminder_sent, follow_up_status)` exist; `follow_up_days varchar(100)` preserved. |
| A4 | `Server/database/schema.sql` matches live DB | **PASS (Fixed during audit)** | **Initial Audit Gap Found:** `schema.sql` had `INDEX idx_patients_code_deleted (patient_code, is_deleted)` while `patient_code` and other previously migrated columns (`date_of_birth`, `appointment_date`, `phone_hash`, `reports`, `birth_history`, `previous_visit_date`, `patient_clinic_type`, `head_circumference_cm`, `hc_z_score`, `'historical'`, `'scheduled'`, `development_history`, `examination`) were missing. Synced `Server/database/schema.sql` 100% with live `patients`, `consultations`, and `patient_audit` definitions. |
| A5 | Dummy / duplicate test data status | **PASS (Preserved, Not Deleted)** | Total `patients` rows: **7,567**. Duplicate/junk rows identified: **7,493 rows** (`id = 14`, `16..7508`, `clinic_id = 3`, `name = 'svsdvf'`, `phone = '3243242432'`, `status = 'hold'`, created `2026-04-29`, with **7,493 linked `consultations`**) + **4 small duplicate groups** (9 rows total). None deleted; awaiting explicit confirmation before cleanup. |

---

### B. Phase 2 — Backend Logic
| # | Check | Status | Verified Evidence |
|---|-------|--------|-------------------|
| B1 | `saveConsultation()` accepts `followUpValue` & `followUpUnit` | **PASS** | Verified in `Server/services/consultation.service.js` and `Server/middlewares/validate.middleware.js` (also updated Joi `followUpValue` `min(1)` → `min(0)` during audit). |
| B2 | `follow_up_date` computed accurately for `days`, `weeks`, `months` | **PASS** | Tested directly against local MariaDB (`medbrainix`) on 2026-12-08: `7 days` → `'2026-12-15'`, `2 weeks` → `'2026-12-22'`, `1 months` → `'2027-01-08'`. |
| B3 | Editing follow-up resets `follow_up_reminder_sent = 0` in DB | **PASS** | Real DB test: manually set `follow_up_reminder_sent = 1`, edited consultation via `saveConsultation` to `1 months`, queried MySQL → `follow_up_reminder_sent` confirmed `0`. |
| B4 | `hasChanges` includes `followUpValue` & `followUpUnit` | **PASS (Fixed during audit)** | **Initial Audit Gap Found:** When a consultation had `NULL` JSON fields (`tests_recommended`, `medications`, `doctor_advice`), `safeJsonParse(null)` returned `null` while normalized arrays were `[]`, causing `no_changes` to return `'updated'`. Fixed in `Server/services/consultation.service.js` to normalize SQL `NULL` arrays to `[]`. Re-tested on live DB: identical payload → `'no_changes'`; changing ONLY follow-up → `'updated'`. |
| B5 | `followUpReminder.service.js` query filters correctly (`ACTIVE`, `is_deleted = 0` on both tables, `follow_up_reminder_sent = 0`) | **PASS** | Verified SQL `WHERE c.follow_up_date = CURDATE() + INTERVAL 1 DAY AND c.follow_up_status = 'ACTIVE' AND c.follow_up_reminder_sent = 0 AND c.is_deleted = 0 AND p.is_deleted = 0`. |
| B6 | `sendFollowUpReminderEmail` & `sendFollowUpReminder` exist and handle missing email/phone safely | **PASS** | Verified `mailerService.sendFollowUpReminderEmail(pidNoEmail, clinicId, '2026-12-09')` returns `false` without throwing; `whatsappService.sendFollowUpReminder` tries `'follow_up_reminder'` template and automatically falls back to Meta-approved `'reminder'` template on unapproved/missing template errors (`132001`/`100`/`2388040`). |
| B7 | Manual trigger test with `follow_up_date = CURDATE() + 1` | **PASS** | Updated test consultation in `medbrainix` to `CURDATE() + INTERVAL 1 DAY`, invoked `checkAndSendFollowUpReminders()` with stubbed external dispatchers: triggered WhatsApp (`waCalls: 1`) + Email (`mailCalls: 1`), returned `{ total: 1, sent: 1 }`, and updated DB `follow_up_reminder_sent = 1`. |

---

### C. Phase 3 — Frontend & Print/History
| # | Check | Status | Verified Evidence |
|---|-------|--------|-------------------|
| C1 | `DoctorAdviceSection.jsx` shows number input + unit dropdown (no free-text input) | **PASS** | Verified in `Client/src/components/doctor/DoctorAdviceSection.jsx` (`aria-label="Follow-up Value"` number input + `aria-label="Follow-up Unit"` select `days`/`weeks`/`months`, plus Clear button resetting both to `null`). |
| C2 | Legacy `follow_up_days` text records (`NULL` structured columns) render without crash | **PASS** | Verified UI renders `Legacy follow-up: 2 weeks` fallback; `formatFollowUpDisplay` & `formatFollowUpHTML` fall back to `follow_up_days`. |
| C3 | AI voice extraction (`analysis.followUp?.afterDays`) flow intact | **PASS** | Verified `DoctorConsultation.jsx` lines ~1147-1150 untouched; AI populates `followUpDays` suggestion without overwriting structured `followUpValue`/`followUpUnit`. |
| C4 | All 7 print templates + `PrescriptionHistoryModal`, `PatientRecords`, `PatientHistoryPortal` display both structured and legacy follow-ups | **PASS** | Verified via `Client/src/utils/followUp.util.js` + Vitest test across all 7 print builders (`PrintPrescription`, `PrintPrescriptionNoFooter`, `PrintPrescriptionNoHeader`, `PrintPrescriptionNoHeaderNoFooter`, `PrintPrescriptionOnlyBigHeader`, `PrintPrescriptionPreprintedSidebar`, `PrintPrescriptionSidebarLayout`) and updates in `PrescriptionHistoryModal.jsx`, `PatientRecords.jsx`, `PatientHistoryPortal.jsx`. |
| C5 | Fresh Vitest + Jest + Vite build after final edits | **PASS (with 1 pre-existing unrelated Vitest fixture gap)** | - **Server Jest:** **9/9 suites passed, 34/34 tests passed**.<br>- **Client Vitest:** **3/4 files passed (21/22 tests)** — all 17 follow-up, print letterhead, and voice-date tests passed. 1 pre-existing test in `src/tests/combinedGrowthChart.test.jsx` failed due to missing `iap2015_boys_height_cm.csv` in repo root (unrelated to this task).<br>- **Client Vite Build:** `vite build` succeeded cleanly in `16.21s` (`dist/` generated, 0 warnings/errors). |

---

### D. Cron Fix (`Server/index.js`)
| # | Check | Status | Verified Evidence |
|---|-------|--------|-------------------|
| D1 | Dead `if (isProduction && false)` cluster block removed | **PASS** | Verified in `Server/index.js`. |
| D2 | `NODE_ENV=production` local run confirms core crons initialize | **PASS** | Ran `NODE_ENV=production PORT=5099 node index.js` and observed exact stdout:<br>`[CLEANUP] Initializing 24-hour prescription retention cleanup service...`<br>`✅ Daily Pediatric Birthday Wishes cron initialized (Scheduled for 09:00 AM every day)`<br>`✅ Core cron jobs initialized (stale-migrate, scheduled-activate, waiting-reminder, follow-up-reminder)`<br>`🔧 Environment: production` |
| D3 | Billing automation (`runAutomatedBilling`) NOT registered in production | **PASS** | Wrapped inside `if (!isProduction)` in `Server/index.js`; confirmed `Dev billing scheduler cron initialized` was NOT logged during `NODE_ENV=production` run. |
| D4 | Unused `cluster` and `os` imports removed | **PASS** | Verified `cluster` and `os` have 0 remaining references in `Server/index.js`. |

---

### E. Edge Cases (Live DB Tested)
| # | Edge Case | Status | Verified Evidence |
|---|-----------|--------|-------------------|
| E1 | Soft-deleted patient with pending follow-up skipped by cron | **PASS** | Set `patients.is_deleted = 1` on due patient → `checkAndSendFollowUpReminders()` excluded consultation (`E1_softDeletedSkipped: true`). |
| E2 | `follow_up_status = 'CANCELLED'` skipped by cron | **PASS** | Restored patient, set `follow_up_status = 'CANCELLED'` → excluded by cron (`E2_cancelledSkipped: true`). |
| E3 | Second visit row for same `patient_code` does not confuse follow-up | **PASS** | Created Visit 2 (`revisit`, `followUpValue = 0`) sharing `patient_code = 'P_AUDIT_1'`: Visit 2 had `follow_up_date = NULL` while Visit 1 retained `'2026-12-09'`. |
| E4 | `followUpValue = 0` or empty stores `follow_up_date = NULL` without crash | **PASS** | Saved `followUpValue = 0, followUpUnit = null` → DB `follow_up_date = NULL`, cron ignored without error. |
| E5 | Patient missing BOTH email and phone does not crash cron | **PASS** | Patient `pid2` (`phone = NULL, email = NULL`) due tomorrow → skipped cleanly (`sent` count excluded it, `follow_up_reminder_sent` remained `0`, no crash). |

---

## 2. Production Database SQL Queries (Copy-Paste Ready for phpMyAdmin)

> **Important:** Run these on production (`jyvflirl_medbrainix`) in order (only if not already applied).

### Query Set 1 — Patient History Portal Table (`patient_portal_auth`)
```sql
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
```

### Query Set 2 — Soft Delete & Audit Trail (`patients`, `consultations`, `patient_audit`)
*(Source: `Server/database/migrate_soft_delete.sql`)*
```sql
ALTER TABLE `patients`
  ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `deleted_at` DATETIME DEFAULT NULL,
  ADD COLUMN `deleted_by` INT DEFAULT NULL,
  ADD INDEX `idx_patients_clinic_deleted` (`clinic_id`, `is_deleted`),
  ADD INDEX `idx_patients_code_deleted` (`patient_code`, `is_deleted`),
  ADD CONSTRAINT `fk_patients_deleted_by`
    FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL;

ALTER TABLE `consultations`
  ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN `deleted_at` DATETIME DEFAULT NULL,
  ADD COLUMN `deleted_by` INT DEFAULT NULL,
  ADD INDEX `idx_consultations_patient_deleted` (`patient_id`, `is_deleted`),
  ADD CONSTRAINT `fk_consultations_deleted_by`
    FOREIGN KEY (`deleted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL;

ALTER TABLE `patient_audit`
  ADD COLUMN `target_patient_id` INT DEFAULT NULL AFTER `patient_id`,
  MODIFY COLUMN `action_type` ENUM('VIEWED', 'LIST_VIEWED', 'CREATED', 'UPDATED', 'DELETED', 'RESTORED') NOT NULL,
  ADD INDEX `idx_audit_target_patient` (`target_patient_id`),
  ADD CONSTRAINT `fk_audit_target_patient`
    FOREIGN KEY (`target_patient_id`) REFERENCES `patients`(`id`) ON DELETE SET NULL;

UPDATE `patient_audit`
SET `target_patient_id` = CAST(`patient_id` AS UNSIGNED)
WHERE `patient_id` REGEXP '^[0-9]+$'
  AND `target_patient_id` IS NULL
  AND CAST(`patient_id` AS UNSIGNED) IN (SELECT `id` FROM `patients`);
```

### Query Set 3 — Phase 1 Cleanup, FK `ON DELETE RESTRICT` & Follow-Up Columns
*(Source: `Server/database/migrate_followup_and_cleanup.sql`)*
```sql
-- 1. Drop dead encrypted-column indexes on `patients`
ALTER TABLE `patients`
  DROP INDEX `idx_patient_name`,
  DROP INDEX `idx_patient_phone`;

-- 2. Replace `ON DELETE CASCADE` with `ON DELETE RESTRICT` on `consultations.patient_id`
--    (Split into two ALTER statements to avoid MariaDB errno 121)
ALTER TABLE `consultations`
  DROP FOREIGN KEY `consultations_ibfk_1`;

ALTER TABLE `consultations`
  ADD CONSTRAINT `fk_consultations_patient`
    FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT;

-- 3. Add structured follow-up reminder columns + composite index on `consultations`
ALTER TABLE `consultations`
  ADD COLUMN `follow_up_value` INT DEFAULT NULL AFTER `follow_up_days`,
  ADD COLUMN `follow_up_unit` ENUM('days','weeks','months') DEFAULT NULL AFTER `follow_up_value`,
  ADD COLUMN `follow_up_date` DATE DEFAULT NULL AFTER `follow_up_unit`,
  ADD COLUMN `follow_up_reminder_sent` TINYINT(1) NOT NULL DEFAULT 0 AFTER `follow_up_date`,
  ADD INDEX `idx_consultations_followup_reminder` (`follow_up_date`, `follow_up_reminder_sent`, `follow_up_status`);
```

### Query Set 4 — Inspect Junk/Test Rows (`svsdvf`, Read-Only Check Before Any Cleanup)
```sql
-- Preview count of the 2026-04-29 bulk test dump in clinic_id = 3
SELECT COUNT(*) AS junk_patient_rows, MIN(id) AS min_id, MAX(id) AS max_id
FROM patients
WHERE clinic_id = 3 AND name = 'svsdvf' AND phone = '3243242432';

-- Preview linked consultations (must be deleted first if cleaning up due to ON DELETE RESTRICT)
SELECT COUNT(*) AS linked_consultations
FROM consultations c
JOIN patients p ON c.patient_id = p.id
WHERE p.clinic_id = 3 AND p.name = 'svsdvf' AND p.phone = '3243242432';
```

### Query Set 5 — Manual Verification Queries
```sql
SHOW INDEX FROM patients;
SHOW CREATE TABLE patients;
SHOW CREATE TABLE consultations;
SHOW CREATE TABLE patient_audit;
```

---

## 3. Deliverables Generated
1. **Audit Report & SQL Queries:** `SELF_AUDIT_REPORT.md`
2. **Synced Schema:** `Server/database/schema.sql`
3. **Migration Files:** `Server/database/migrate_soft_delete.sql`, `Server/database/migrate_soft_delete.js`, `Server/database/migrate_followup_and_cleanup.sql`
4. **Fresh Database Dump (Structure + Data):** `medbrainix_export.sql` (`4,121,602` bytes)
5. **Fresh Code Archives:** `Server.zip` (`155` files, `11,368,344` bytes) & `Client.zip` (`137` files, `4,422,954` bytes) — `node_modules`, `dist`, `coverage`, and `.git` excluded.
