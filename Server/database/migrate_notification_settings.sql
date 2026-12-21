-- ============================================================================
-- Clinic Notification Settings Migration (`clinics`)
-- Safe for MySQL 5.7 and MariaDB (phpMyAdmin SQL tab)
-- Note: Pehle database backup le lo.
-- Default value 1 (ON) hai, isliye existing clinics ka behaviour same rahega.
-- ============================================================================

-- Agar `email_notifications_enabled` column pehle se ho to ye line skip karo
ALTER TABLE `clinics`
  ADD COLUMN `email_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `show_history_portal_qr_on_rx`;

-- Agar `whatsapp_notifications_enabled` column pehle se ho to ye line skip karo
ALTER TABLE `clinics`
  ADD COLUMN `whatsapp_notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1 AFTER `email_notifications_enabled`;

