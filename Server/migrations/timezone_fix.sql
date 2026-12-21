-- =============================================================================
-- Migration & Cleanup: Billing Timezone Fix (Run manually in phpMyAdmin)
-- Date: 2026-12-09
--
-- Safety Guarantee:
--   Only modifies `billing_audit.created_at` column type and deletes dummy/test
--   billing data (`billing_audit` BILL rows, `bills`, `bill_items`,
--   `bill_payments`, `bill_sequences`). Does NOT touch `patients`,
--   `consultations`, `users`, `clinics`, `subscription_history`, or `clinic_services`.
-- =============================================================================

-- 1. billing_audit.created_at ko TIMESTAMP se DATETIME me badlo
--    (TIMESTAMP auto-converts based on session timezone — DATETIME safe hai explicit IST values ke liye)
ALTER TABLE billing_audit MODIFY COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP;

-- 2. Billing ka dummy/test data cleanup (sirf ye tables — FK cascade order ka dhyan rakha gaya hai)
DELETE FROM billing_audit WHERE entity_type = 'BILL';
DELETE FROM bills;          -- bill_items aur bill_payments cascade se khud delete ho jayenge (ON DELETE CASCADE)
DELETE FROM bill_sequences; -- bill numbering (C1, C2...) fresh se shuru hoga
