-- Add per-clinic prescription QR visibility toggles (default OFF)
ALTER TABLE clinics
  ADD COLUMN show_self_reg_qr_on_rx TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN show_history_portal_qr_on_rx TINYINT(1) NOT NULL DEFAULT 0;
