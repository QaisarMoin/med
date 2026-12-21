-- Add priority ordering to the clinic services catalog.
ALTER TABLE clinic_services
  ADD COLUMN priority ENUM('none','1-High','2-Medium','3-Low') NOT NULL DEFAULT 'none'
  AFTER category;
