-- ENSURE TABLE EXISTS: subscription_history
CREATE TABLE IF NOT EXISTS `subscription_history` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `clinic_id` int(11) NOT NULL,
  `plan` varchar(100) NOT NULL,
  `payment_id` varchar(100) DEFAULT NULL,
  `payment_method` varchar(50) DEFAULT NULL,
  `payment_email` varchar(100) DEFAULT NULL,
  `payment_contact` varchar(20) DEFAULT NULL,
  `amount_paid` decimal(10,2) NOT NULL,
  `status` enum('paid','pending','failed') DEFAULT 'paid',
  `type` enum('NEW','UPGRADE','ADD_DOCTOR','RENEWAL') NOT NULL DEFAULT 'NEW',
  `extra_doctors_count` int(11) DEFAULT 0,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `clinic_id` (`clinic_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ENSURE COLUMNS EXIST IN clinics
ALTER TABLE clinics 
ADD COLUMN IF NOT EXISTS last_payment_amount decimal(10,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS last_payment_date timestamp NULL DEFAULT NULL,
ADD COLUMN IF NOT EXISTS subscription_end_date datetime DEFAULT NULL;

-- ENSURE COLUMNS EXIST IN subscription_history (in case table already existed but was old)
ALTER TABLE subscription_history 
ADD COLUMN IF NOT EXISTS payment_id VARCHAR(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS payment_email VARCHAR(100) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS payment_contact VARCHAR(20) DEFAULT NULL,
ADD COLUMN IF NOT EXISTS type ENUM('NEW', 'UPGRADE', 'ADD_DOCTOR', 'RENEWAL') DEFAULT 'NEW',
ADD COLUMN IF NOT EXISTS extra_doctors_count INT DEFAULT 0;
