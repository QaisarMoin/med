-- ==============================================================================
-- Bal Gopal Children's Neuro Clinic (Clinic ID: 30) - Complete Live Migration Data
-- Target Database: jyvflirl_medbrainix (or local medbrainix)
-- Generated on: 2026-11-29T12:08:44.561Z
-- ==============================================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;

-- ------------------------------------------------------------------------------
-- 1. Users (Doctor: Dr. Payal Keswani [ID: 37], Receptionist: Ashish [ID: 39])
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `users` (`id`, `name`, `email`, `gender`, `organization_name`, `password`, `role`, `mobile_number`, `google_id`, `profile_picture`, `email_verified`, `clinic_id`, `tutorial_completed`, `status`, `created_at`, `updated_at`, `billing_status`, `consultation_accepted`) VALUES
  (37, 'Payal Keswani', 'balgopalchildrensneuroclinic@gmail.com', NULL, NULL, '$2a$10$xi/So95xwIBUbSWRbZj2Vu9GNKJuFSGUnzjvLwrz7YZPD1/256/o2', 'admin', NULL, NULL, NULL, 0, 30, 1, 'active', '2026-09-18 10:21:41', '2026-09-21 06:11:32', 'active', 1),
  (39, 'ashish', 'ad201054@gmail.com', 'Male', NULL, '$2a$10$JRfoq5elNhIjWApf6ybf3eszPHN0AeM7fmlw2mtLLLxo362sqQC6q', 'receptionist', 9302300834, NULL, NULL, 0, 30, 0, 'active', '2026-09-21 06:14:18', '2026-09-21 06:14:18', 'active', 0);

-- ------------------------------------------------------------------------------
-- Ensure all modern columns exist in clinics table before inserting
ALTER TABLE `clinics`
  ADD COLUMN IF NOT EXISTS `watermark_image` VARCHAR(255) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `header_image` VARCHAR(500) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `footer_image` VARCHAR(500) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `primary_color` VARCHAR(20) DEFAULT '#2b6cb0',
  ADD COLUMN IF NOT EXISTS `secondary_color` VARCHAR(20) DEFAULT '#2d3748',
  ADD COLUMN IF NOT EXISTS `sidebar_heading` VARCHAR(255) DEFAULT 'उपचार',
  ADD COLUMN IF NOT EXISTS `sidebar_points` LONGTEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `preprinted_sidebar_position` VARCHAR(10) DEFAULT 'left',
  ADD COLUMN IF NOT EXISTS `preprinted_header_height` INT(11) DEFAULT 56,
  ADD COLUMN IF NOT EXISTS `preprinted_footer_height` INT(11) DEFAULT 30,
  ADD COLUMN IF NOT EXISTS `card_holder_name` VARCHAR(255) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `card_number` VARCHAR(255) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `card_expiry` VARCHAR(10) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `card_cvv` VARCHAR(10) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS `auto_renew` TINYINT(1) DEFAULT 1,
  ADD COLUMN IF NOT EXISTS `target_plan_type` VARCHAR(50) DEFAULT 'single',
  ADD COLUMN IF NOT EXISTS `target_billing_cycle` VARCHAR(50) DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS `prescription_template` VARCHAR(50) DEFAULT 'PrintPrescription';

-- 2. Clinic (Bal Gopal Children's Neuro Clinic [ID: 30])
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `clinics` (`id`, `name`, `logo`, `watermark_image`, `header_image`, `footer_image`, `address`, `city`, `state`, `pincode`, `country`, `phone`, `email`, `email_password`, `website`, `opening_time`, `closing_time`, `working_days`, `appointment_duration`, `consultation_fees`, `doctor_id`, `trial_start_date`, `trial_end_date`, `subscription_status`, `subscription_end_date`, `plan_type`, `billing_cycle`, `extra_doctors`, `last_payment_amount`, `last_payment_date`, `created_at`, `updated_at`, `card_holder_name`, `card_number`, `card_expiry`, `card_cvv`, `auto_renew`, `target_plan_type`, `target_billing_cycle`, `prescription_template`, `sidebar_heading`, `sidebar_points`, `primary_color`, `secondary_color`, `preprinted_sidebar_position`, `preprinted_header_height`, `preprinted_footer_height`) VALUES
  (30, 'Bal Gopal Children\'s Neuro Clinic ', '/uploads/signatures/clinic-logo-1789728906894-189227073.jpeg', '/uploads/signatures/clinic-logo-1789742387705-208748076.png', '/uploads/signatures/clinic-logo-1789742387698-942099051.jpeg', '/uploads/signatures/clinic-logo-1789742387702-47797350.jpeg', '  1063, near Janjyoti, Dr. Pawan Staapak), Golbazar, wright town, Jawalpur', 'Jabalpur', 'Madhya Pradesh', '1063', 'India', '8447096306', 'balgopalchildrensneuroclinic@gmail.com', '', '', '10:00:00', '17:30:00', 'Mon,Tue,Wed,Thu,Fri,Sat', 15, 500, 37, '2026-09-18 18:21:41', '2026-10-18 18:23:41', 'active', '2026-10-18 18:24:00', 'multiple', 'monthly', 0, 799.00, '2026-09-18 10:24:00', '2026-09-18 10:21:41', '2026-09-22 08:16:14', 'Dr. Payal Keshwani', '4111-1111-1111-1111', '12/28', '123', 1, 'single', 'monthly', 'PrintPrescriptionSidebarLayout', 'उपचार', '[\"दौरे/झटके आना (जन्मजात/बुखार के समय)\",\"मांसपेशियों/नसों की कमजोरी\",\"जन्म से ना चल पाना।\",\"हाथ पैर अकड़ना\",\"चलते समय बार-बार गिरना\",\"सिरदर्द होना (माइग्रेन)\",\"चक्कर आना (Vertigo)\",\"संतुलन ना बना पाना (Ataxia)\",\"लकवा (पीडियाट्रिक्स स्ट्रोक)\",\"ध्यान भाव एवं अति\",\"सक्रियता विकार (ADHD)\",\"अत्यधिक चंचल होना\",\"पढ़ाई में ध्यान न लगना।\",\"ऑटिज्म स्पेक्ट्रम डिसऑर्डर (ASD)\",\"असामान्य व्यवहार, मंद बुद्धि\",\"अनुवांशिक बीमारियाँ / जन्मजात विकार\",\"मस्तिष्क का बुखार\",\"बात करते समय आँखों या मुँह का टेढ़ा होना\",\"पेरीसिक्यूशन (TICS)\",\"मस्तिष्क पक्षाघात (सेरेब्रल पाल्सी)\"]', '#302222', '#44273b', 'left', 56, 30);

-- ------------------------------------------------------------------------------
-- 3. Doctor Profile (Dr. Payal Keswani - Pediatric Neurologist)
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `doctor_profiles` (`id`, `user_id`, `designation`, `degree`, `signature`, `created_at`, `updated_at`) VALUES
  (5, 37, 'Pediatric Neurologist', '[\"MBBS\",\"DNB Pediatrics\",\"P PDF Pediatric Neurology\"]', NULL, '2026-09-18 10:59:31', '2026-09-21 06:11:32');

-- ------------------------------------------------------------------------------
-- 4. Clinic Type (Subtype: Pediatric Neurology [ID: 3])
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `clinic_selected_types` (`clinic_id`, `type_id`) VALUES
  (30, 3);

-- ------------------------------------------------------------------------------
-- 5. Subscription History (Payments & Plan Records)
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `subscription_history` (`id`, `clinic_id`, `plan`, `payment_id`, `payment_method`, `payment_email`, `payment_contact`, `amount_paid`, `status`, `type`, `extra_doctors_count`, `created_at`) VALUES
  (52, 30, 'Starter Monthly (Incl. Admin) [Auto-Paid]', 'pay_auto_np9kflxz0021', 'Card ending in 1111', 'balgopalchildrensneuroclinic@gmail.com', '8447096306', 799.00, 'paid', 'NEW', 0, '2026-09-18 10:24:00'),
  (53, 30, 'Pro Monthly (Failed)', 'order_Tezp7SKGcGYulh', NULL, NULL, NULL, 1066.00, 'failed', 'NEW', 0, '2026-09-22 07:16:57'),
  (54, 30, 'Pro Monthly (Failed)', 'pay_TezspVwSKzNjF1', NULL, NULL, NULL, 1066.00, 'failed', 'NEW', 0, '2026-09-22 07:17:34'),
  (55, 30, 'Pro Monthly (Failed)', 'pay_TezspVwSKzNjF1', NULL, NULL, NULL, 1066.00, 'failed', 'NEW', 0, '2026-09-22 07:17:40'),
  (56, 30, 'Pro Monthly (Failed)', 'pay_Tezvv4gpsYJvVO', NULL, NULL, NULL, 1066.00, 'failed', 'NEW', 0, '2026-09-22 07:20:29'),
  (57, 30, 'Pro Monthly (Failed)', 'pay_Tezvv4gpsYJvVO', NULL, NULL, NULL, 1066.00, 'failed', 'NEW', 0, '2026-09-22 07:20:36'),
  (58, 30, 'Pro Monthly (Failed)', 'order_TezsLkQrLWQgdF', NULL, NULL, NULL, 1066.00, 'failed', 'NEW', 0, '2026-09-22 07:24:47'),
  (59, 30, 'Pro Monthly (Failed)', 'order_Tf0Z9K5Ho37ARs', NULL, NULL, NULL, 1067.00, 'failed', 'NEW', 0, '2026-09-22 08:12:16');

-- ------------------------------------------------------------------------------
-- 6. Clinic Medicines (82 Custom Neurological Medicines)
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `clinic_medicines` (`id`, `clinic_id`, `user_id`, `name`, `default_dosage`, `default_duration`, `default_food_relation`, `is_active`, `created_at`, `updated_at`) VALUES
  (164, 30, 37, 'Paracetamol 650mg', '1 Tablet', '5 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (165, 30, 37, 'Ibuprofen 400mg', '1 Tablet', '5 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (166, 30, 37, 'Amoxicillin 500mg', '1 Capsule', '5 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (167, 30, 37, 'Azithromycin 500mg', '1 Tablet', '3 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (168, 30, 37, 'Cetirizine 10mg', '1 Tablet', '5 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (169, 30, 37, 'Omeprazole 20mg', '1 Capsule', '14 Days', 'Before Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (170, 30, 37, 'Pantoprazole 40mg', '1 Tablet', '14 Days', 'Before Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (171, 30, 37, 'Metformin 500mg', '1 Tablet', '30 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (172, 30, 37, 'Amlodipine 5mg', '1 Tablet', '30 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (173, 30, 37, 'Atenolol 50mg', '1 Tablet', '30 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (174, 30, 37, 'Aspirin 75mg', '1 Tablet', '30 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (175, 30, 37, 'Vitamin D3', '1 Tablet', '90 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (176, 30, 37, 'Calcium Tablets', '1 Tablet', '30 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (177, 30, 37, 'Multivitamin', '1 Tablet', '30 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (178, 30, 37, 'Diclofenac 50mg', '1 Tablet', '5 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (179, 30, 37, 'Ciprofloxacin 500mg', '1 Tablet', '5 Days', 'After Food', 1, '2026-09-18 11:01:45', '2026-09-18 11:01:45'),
  (181, 30, 37, 'Syp Levetiracetam 100mg', '1ml', '', 'After Food', 1, '2026-09-18 11:36:25', '2026-09-18 11:36:25'),
  (182, 30, 37, 'Tab Methylphenidate 10mg', 'Morning 9–10 AM & Evening 4 P', '', 'After Food', 1, '2026-09-18 11:37:04', '2026-09-18 11:37:04'),
  (183, 30, 37, 'Syp Sodium Valproate (Valprol) 200mg', '5ml', '', 'After Food', 1, '2026-09-18 11:37:30', '2026-09-18 11:37:30'),
  (184, 30, 37, 'Syp Prednisolone (Omnacortil) 15mg', '5ml', '', 'After Food', 1, '2026-09-18 11:37:59', '2026-09-18 11:37:59'),
  (185, 30, 37, 'Tab Lanzoprazole (Rebate Jr) 15mg', '', '', 'Before Food', 1, '2026-09-18 11:38:25', '2026-09-18 11:38:25'),
  (186, 30, 37, 'Vitamin D Shot 60,000 IU', 'Once Weekly × 4 Weeks', '4 Days', 'After Food', 1, '2026-09-18 11:38:55', '2026-09-18 11:38:55'),
  (187, 30, 37, 'Vit E 400mg', '', '', 'After Food', 1, '2026-09-18 11:39:27', '2026-09-18 11:39:27'),
  (188, 30, 37, 'Vit C 500mg', '1', '', 'After Food', 1, '2026-09-18 11:39:48', '2026-09-18 11:39:48'),
  (189, 30, 37, 'Tab Risperidone 0.5mg', '1', '', 'After Food', 1, '2026-09-18 11:40:01', '2026-09-18 11:40:01'),
  (190, 30, 37, 'Tab Clonidine 100mcg', '½ Tablet HS', '', 'After Food', 1, '2026-09-18 11:40:18', '2026-09-18 11:40:18'),
  (191, 30, 37, 'Syp Autinorm', '5 ml', '1 Days', 'After Food', 1, '2026-09-18 11:40:39', '2026-09-18 11:40:39'),
  (192, 30, 37, 'Syp L-Carnosine 400mg/5ml', '5 ml', '', 'After Food', 1, '2026-09-18 11:41:03', '2026-09-18 11:41:03'),
  (193, 30, 37, 'Syp Calibrain', '5 ml', '', 'After Food', 1, '2026-09-18 11:41:16', '2026-09-18 11:41:16'),
  (194, 30, 37, 'Vitamin D Drops 800 IU/', '1 ml OD', '', 'After Food', 1, '2026-09-18 11:42:20', '2026-09-18 11:42:20'),
  (195, 30, 37, 'Calibrain Neo Drops', 'OD', '', 'After Food', 1, '2026-09-18 11:42:45', '2026-09-18 11:42:45'),
  (196, 30, 37, 'Syp Biq', '5 ml', '', 'After Food', 1, '2026-09-18 11:43:06', '2026-09-18 11:43:06'),
  (197, 30, 37, 'Tab Esomeprazole 40mg', '', '', 'After Food', 1, '2026-09-18 11:43:23', '2026-09-18 11:43:23'),
  (198, 30, 37, 'Syp Oxcarbazepine 300mg/5ml', '', '', 'After Food', 1, '2026-09-18 11:43:30', '2026-09-18 11:43:30'),
  (199, 30, 37, 'Syp Phenobarb 20mg/5ml', '', '', 'After Food', 1, '2026-09-18 11:43:35', '2026-09-18 11:43:35'),
  (200, 30, 37, 'Syp Phenytoin 30mg/5ml', '', '', 'After Food', 1, '2026-09-18 11:43:41', '2026-09-18 11:43:41'),
  (201, 30, 37, 'Syp Lacosamide 15mg/1ml', '', '', 'After Food', 1, '2026-09-18 11:43:46', '2026-09-18 11:43:46'),
  (202, 30, 37, 'Tab Sodium Valproate 200mg/300mg/400mg/500mg', '', '', 'After Food', 1, '2026-09-18 11:44:03', '2026-09-18 11:44:03'),
  (203, 30, 37, 'Tab Lacosamide 50mg/100mg', '', '', 'After Food', 1, '2026-09-18 11:44:10', '2026-09-18 11:44:10'),
  (204, 30, 37, 'Tab Oxcarbazepine 150mg/300mg/450mg', '', '', 'After Food', 1, '2026-09-18 11:44:15', '2026-09-18 11:44:15'),
  (205, 30, 37, 'Tab Cognicare', '', '', 'After Food', 1, '2026-09-18 11:44:20', '2026-09-18 11:44:20'),
  (206, 30, 37, 'Tab Leucorin 15mg', '½ Tablet', '', 'After Food', 1, '2026-09-18 11:44:31', '2026-09-18 11:44:31'),
  (207, 30, 37, 'Syp Samiron', '', '', 'After Food', 1, '2026-09-18 11:44:43', '2026-09-18 11:44:43'),
  (208, 30, 37, 'Tab Thiamine 100mg', 'BD/TDS', '', 'After Food', 1, '2026-09-18 11:45:07', '2026-09-18 11:45:07'),
  (209, 30, 37, 'Tab Biotin 5mg/10mg', '', '', 'After Food', 1, '2026-09-18 11:45:58', '2026-09-18 11:45:58'),
  (210, 30, 37, 'Midazolam Nasal Spray 1.25mg/puff', 'As needed for seizures >2 min', '', 'No Relation', 1, '2026-09-18 11:46:35', '2026-09-18 11:46:35'),
  (211, 30, 37, 'Tab Clobazam 5mg', '', '', 'After Food', 1, '2026-09-18 11:46:50', '2026-09-18 11:46:50'),
  (212, 30, 37, 'Syp Cloba 2.5mg', '1ml', '', 'After Food', 1, '2026-09-18 11:47:02', '2026-09-18 11:47:02'),
  (213, 30, 37, 'Syp Clobium 5mg', '5ml', '', 'After Food', 1, '2026-09-18 11:47:13', '2026-09-18 11:47:13'),
  (214, 30, 37, 'Tab Clonazepam 0.25mg', '', '', 'After Food', 1, '2026-09-18 11:47:20', '2026-09-18 11:47:20'),
  (215, 30, 37, 'Syp Melatonin 3mg', '5ml', '', 'After Food', 1, '2026-09-18 11:47:30', '2026-09-18 11:47:30'),
  (216, 30, 37, 'Tab Melatonin 3mg', '', '', 'After Food', 1, '2026-09-18 11:47:36', '2026-09-18 11:47:36'),
  (217, 30, 37, 'Syp Triclofos 500mg', '5ml', '', 'After Food', 1, '2026-09-18 11:47:46', '2026-09-18 11:47:46'),
  (218, 30, 37, 'L-Carnosine 400mg', '5ml', '', 'After Food', 1, '2026-09-18 11:47:55', '2026-09-18 11:47:55'),
  (219, 30, 37, 'Syp L-Carnitine 500mg', '5ml', '', 'After Food', 1, '2026-09-18 11:48:11', '2026-09-18 11:48:11'),
  (220, 30, 37, 'Tab Methylcobalamine', '1 Tablet OD', '', 'After Food', 1, '2026-09-18 11:48:20', '2026-09-18 11:48:20'),
  (221, 30, 37, 'Syp Piracetam', '5 ml OD', '', 'After Food', 1, '2026-09-18 11:48:32', '2026-09-18 11:48:32'),
  (222, 30, 37, 'Syp Brivaracetam 10mg', '1ml', '', 'After Food', 1, '2026-09-18 11:48:42', '2026-09-18 11:48:42'),
  (223, 30, 37, 'Syp Methylcobalamine', '', '', 'After Food', 1, '2026-09-18 11:48:54', '2026-09-18 11:48:54'),
  (224, 30, 37, 'Calibrain Neo Drops', '', '', 'After Food', 1, '2026-09-18 11:48:59', '2026-09-18 11:48:59'),
  (225, 30, 37, 'Simyl MCT Oil', '', '', 'After Food', 1, '2026-09-18 11:49:05', '2026-09-18 11:49:05'),
  (226, 30, 37, 'Nasoclear Nasal Drops', '', '', 'After Food', 1, '2026-09-18 11:49:10', '2026-09-18 11:49:10'),
  (227, 30, 37, 'Nebulization with Budesonide', '', '', 'After Food', 1, '2026-09-18 11:49:16', '2026-09-18 11:49:16'),
  (228, 30, 37, 'Nebulization with Salbutamol', '', '', 'After Food', 1, '2026-09-18 11:49:21', '2026-09-18 11:49:21'),
  (229, 30, 37, 'Tab Pyridoxine 500mg', '', '', 'After Food', 1, '2026-09-18 11:49:26', '2026-09-18 11:49:26'),
  (230, 30, 37, 'Tab Betahistine 16mg', '', '', 'After Food', 1, '2026-09-18 11:49:32', '2026-09-18 11:49:32'),
  (231, 30, 37, 'Syp Domperidone 5mg', '5ml', '', 'After Food', 1, '2026-09-18 11:49:41', '2026-09-18 11:49:41'),
  (232, 30, 37, 'Syp Ondansetron 2mg', '5ml', '', 'After Food', 1, '2026-09-18 11:49:54', '2026-09-18 11:49:54'),
  (233, 30, 37, 'Tab Pyridostigmine 60mg', '', '', 'After Food', 1, '2026-09-18 11:49:59', '2026-09-18 11:49:59'),
  (234, 30, 37, 'Tab Glycopyrrolate 1mg', '', '', 'After Food', 1, '2026-09-18 11:50:04', '2026-09-18 11:50:04'),
  (235, 30, 37, 'Tab Trihexyphenidyl 2mg', '', '', 'After Food', 1, '2026-09-18 11:50:09', '2026-09-18 11:50:09'),
  (236, 30, 37, 'Tab Gabapentin 100mg', '', '', 'After Food', 1, '2026-09-18 11:50:14', '2026-09-18 11:50:14'),
  (237, 30, 37, 'Tab Pramipexole 0.125mg', '', '', 'After Food', 1, '2026-09-18 11:50:18', '2026-09-18 11:50:18'),
  (238, 30, 37, 'Syp Albendazole 200mg', '5ml', '', 'After Food', 1, '2026-09-18 11:50:26', '2026-09-18 11:50:26'),
  (239, 30, 37, 'Tab Albendazole 200mg/400mg', '', '', 'After Food', 1, '2026-09-18 11:50:31', '2026-09-18 11:50:31'),
  (240, 30, 37, 'Tab Pregabalin 75mg', '', '', 'After Food', 1, '2026-09-18 11:50:37', '2026-09-18 11:50:37'),
  (241, 30, 37, 'Tab Naproxen 500mg', '', '', 'After Food', 1, '2026-09-18 11:50:41', '2026-09-18 11:50:41'),
  (242, 30, 37, 'Tab Amitriptyline 10mg', '', '', 'After Food', 1, '2026-09-18 11:50:46', '2026-09-18 11:50:46'),
  (243, 30, 37, 'Tab Fluoxetine 20mg', '', '', 'After Food', 1, '2026-09-18 11:50:51', '2026-09-18 11:50:51'),
  (244, 30, 37, 'Syp Fluoxetine 20mg/5ml', '', '', 'After Food', 1, '2026-09-18 11:50:56', '2026-09-18 11:50:56'),
  (245, 30, 37, 'Tab Levodopa + Carbidopa 125mg', '', '', 'After Food', 1, '2026-09-18 11:51:01', '2026-09-18 11:51:01'),
  (246, 30, 37, 'Tab Amantadine 129mg', '', '', 'After Food', 1, '2026-09-18 11:51:06', '2026-09-18 11:51:06');

-- ------------------------------------------------------------------------------
-- 7. Clinic Tests (48 Diagnostic Tests: EEG, BERA, MRI, NCV, etc.)
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `clinic_tests` (`id`, `clinic_id`, `user_id`, `name`, `category`, `is_active`, `created_at`, `updated_at`) VALUES
  (174, 30, 37, 'Lipid Profile', 'Blood', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (175, 30, 37, 'Blood Sugar Fasting (FBS)', 'Blood', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (176, 30, 37, 'HbA1c', 'Blood', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (177, 30, 37, 'Thyroid Profile (T3, T4, TSH)', 'Blood', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (178, 30, 37, 'Liver Function Test (LFT)', 'Blood', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (180, 30, 37, 'Chest X-Ray (PA View)', 'Imaging', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (181, 30, 37, 'USG Abdomen & Pelvis', 'Imaging', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (182, 30, 37, 'MRI Brain', 'Imaging', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (183, 30, 37, 'CT Scan Head', 'Imaging', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (184, 30, 37, 'Urine Routine & Microscopy', 'Laboratory', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (185, 30, 37, 'Stool Routine', 'Laboratory', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (186, 30, 37, 'Sputum AFB', 'Laboratory', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (187, 30, 37, 'ECG', 'Cardiac', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (188, 30, 37, 'Echocardiogram (2D Echo)', 'Cardiac', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (189, 30, 37, 'Treadmill Test (TMT)', 'Cardiac', 1, '2026-09-18 10:59:40', '2026-09-18 10:59:40'),
  (192, 30, 37, 'CBC with Peripheral Smear', 'Blood', 1, '2026-09-18 11:03:03', '2026-09-18 11:03:03'),
  (193, 30, 37, 'RFT', 'Blood', 1, '2026-09-18 11:05:21', '2026-09-18 11:05:21'),
  (194, 30, 37, 'Vitamin B12 Level', 'Blood', 1, '2026-09-18 11:05:58', '2026-09-18 11:05:58'),
  (195, 30, 37, 'Vitamin D Level', 'Blood', 1, '2026-09-18 11:06:42', '2026-09-18 11:06:42'),
  (196, 30, 37, 'RBS Random and Serum', 'Blood', 1, '2026-09-18 11:06:54', '2026-09-18 11:06:54'),
  (197, 30, 37, 'Whole Exome Sequencing', 'Laboratory', 1, '2026-09-18 11:25:55', '2026-09-18 11:25:55'),
  (199, 30, 37, 'IQ Assessment', 'Other', 1, '2026-09-18 11:27:43', '2026-09-18 11:27:43'),
  (200, 30, 37, 'Behaviour Assessment', 'Other', 1, '2026-09-18 11:27:55', '2026-09-18 11:27:55'),
  (201, 30, 37, 'Vanderbilt Test', 'Other', 1, '2026-09-18 11:28:08', '2026-09-18 11:28:08'),
  (202, 30, 37, 'CAR Score / CARS', 'Other', 1, '2026-09-18 11:28:18', '2026-09-18 11:28:18'),
  (203, 30, 37, 'Serum Copper', 'Laboratory', 1, '2026-09-18 11:28:42', '2026-09-18 11:28:42'),
  (204, 30, 37, 'Serum Ceruloplasmin', 'Laboratory', 1, '2026-09-18 11:28:54', '2026-09-18 11:28:54'),
  (205, 30, 37, 'Urine Copper 24 Hours', 'Laboratory', 1, '2026-09-18 11:29:03', '2026-09-18 11:29:03'),
  (206, 30, 37, 'CSF Analysis', 'Laboratory', 1, '2026-09-18 11:29:14', '2026-09-18 11:29:14'),
  (207, 30, 37, 'Fundus', 'Imaging', 1, '2026-09-18 11:29:31', '2026-09-18 11:29:31'),
  (208, 30, 37, 'NMO/MOG Antibody – CSF', 'Laboratory', 1, '2026-09-18 11:29:42', '2026-09-18 11:29:42'),
  (209, 30, 37, 'Autoimmune Encephalitis Panel', 'Laboratory', 1, '2026-09-18 11:29:58', '2026-09-18 11:29:58'),
  (210, 30, 37, 'Urine Methylmalonic Acid Analysis', 'Laboratory', 1, '2026-09-18 11:30:06', '2026-09-18 11:30:06'),
  (211, 30, 37, 'USG Brain', 'Imaging', 1, '2026-09-18 11:30:59', '2026-09-18 11:30:59'),
  (212, 30, 37, 'USG Abdomen', 'Imaging', 1, '2026-09-18 11:31:05', '2026-09-18 11:31:05'),
  (213, 30, 37, 'CT Head Plain', 'Imaging', 1, '2026-09-18 11:31:23', '2026-09-18 11:31:23'),
  (214, 30, 37, 'CT Head with 3D Reconstruction', 'Imaging', 1, '2026-09-18 11:31:32', '2026-09-18 11:31:32'),
  (215, 30, 37, 'EEG – Awake Sleep with Activation Process', 'Other', 1, '2026-09-18 11:32:42', '2026-09-18 11:32:42'),
  (216, 30, 37, 'Video EEG', 'Other', 1, '2026-09-18 11:32:50', '2026-09-18 11:32:50'),
  (217, 30, 37, 'NCV – All 4 Limb / Upper Limb / Lower Limb', 'Other', 1, '2026-09-18 11:32:57', '2026-09-18 11:32:57'),
  (218, 30, 37, 'BERA', 'Other', 1, '2026-09-18 11:33:04', '2026-09-18 11:33:04'),
  (219, 30, 37, 'VEP', 'Other', 1, '2026-09-18 11:33:11', '2026-09-18 11:33:11'),
  (220, 30, 37, 'MR angiogram', 'Imaging', 1, '2026-09-21 06:39:12', '2026-09-21 06:39:12'),
  (221, 30, 37, 'MR Brain with contrast', 'Imaging', 1, '2026-09-21 06:39:31', '2026-09-21 06:39:31'),
  (222, 30, 37, 'MR Brain with orbiral cuts / Fat supressed Images', 'Imaging', 1, '2026-09-21 06:40:03', '2026-09-21 06:40:03'),
  (223, 30, 37, 'MR venogram', 'Imaging', 1, '2026-09-21 06:40:17', '2026-09-21 06:40:17'),
  (224, 30, 37, 'MR Brain CISS images', 'Imaging', 1, '2026-09-21 06:40:32', '2026-09-21 06:40:32'),
  (225, 30, 37, 'MR Brain - newborn sequences', 'Imaging', 1, '2026-09-21 06:40:59', '2026-09-21 06:40:59');

-- ------------------------------------------------------------------------------
-- 8. Patients (5 Registered Patients: IDs 7524, 7525, 7526, 7527, 7528)
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `patients` (`id`, `name`, `age`, `gender`, `phone`, `email`, `address`, `clinic_id`, `doctor_id`, `status`, `visit_type`, `queue_entered_at`, `consultation_fees`, `reminder_2hr_sent`, `registered_by`, `consent_given`, `created_at`, `updated_at`, `birth_history`, `head_circumference_cm`) VALUES
  (7524, 'd280d615a71663389ccd80cb80212572:1d3f86d39c3f04d65a655868e2f76581', 25, 'male', '5c2033c6a8ea40b7dee75aa7b2d2eba7:c090b35a82a450064c8180333fdce6b4', 'c6e3ad36e9815048d260681abf694229:8cc4b5e35ff3c972a0923a7ed161194b50b90f864b4e83c80b6253e20995f457', '8c91589d67e42a864dc39315e58db6b4:d0e2b3c029a42e23bc0a9dc5431460b8d78caf6df4aa1f7467f6b011778351c4', 30, 37, 'completed', 'new', '2026-09-18 19:53:40', 500.00, 0, 37, 1, '2026-09-18 11:53:40', '2026-09-21 06:09:35', NULL, NULL),
  (7525, '2e61f66e17e9f707b95914082047af41:9eeebe0430d0267beeeaf598a130c0ca', 22, 'female', '47a65aa9b59eea491abea7e87bae3408:7e0dc957a1de62a64b1a07eaabef651f', '9aeaa5e967a7ceab2423b02e6f48ad10:d0fc2da66cf17b11c506b53cf2bc78b7d939b4b1b629d3b2d3e3cf6d29f88f31', '0b783e2a3ec908542cb24d6121440f19:faf26d076940ef4614d9f8d98e7c6e7286fa832c35bfff4286466a97147fc96f', 30, 37, 'completed', 'new', '2026-09-18 20:15:37', 500.00, 0, NULL, 1, '2026-09-18 12:15:37', '2026-09-18 13:42:45', NULL, NULL),
  (7526, 'cef1de1858e975447378a89d3fd4d0d6:fc4768cc82159a7e43266df338572cc7', 23, 'female', '1838603911405ee61c4e1a05d81e7f59:267e23fdce50fe03041795dc6f3beeb5', 'd9e72ddc6f0e51118e5113229b35ba9e:6c95f14babab154b7db852f8ebbad12f9121effef6c19f7510e05a7be38ff9a4', 'ab07673cd5c54f88a80a12da0f7e111c:f965d1646b1b3e0403d1f3f72818f276342f95a3af1162c8539bb91df3c4f9fb', 30, 37, 'hold', 'new', '2026-09-18 20:37:07', 500.00, 0, 37, 1, '2026-09-18 12:37:07', '2026-09-21 07:00:00', NULL, NULL),
  (7527, '995b389ca5d47e30ffd6eac0e11081a6:2c7f492bfe680c1036a007215f929ebb', 22, 'male', 'b5f33658b602de3ec52682d93f8d8851:007a9a7d6ca79ba25b877fcef2a22851', '4770b2053cf178fa69c72870ac6948a1:340912278f5e1b066223884cfe65399252b6baabca7c2beffb44265cfd04bc3e', '9c4dc68930e221b943a95d8dafa38626:243dd0cb75d62949a959ab067c4cd210', 30, 37, 'hold', 'new', '2026-09-18 22:07:11', 500.00, 0, NULL, 1, '2026-09-18 14:07:11', '2026-09-21 06:08:10', NULL, NULL),
  (7528, '8bb8d6b53846509c18802e584a195890:1bb5e060e83164474046fc5d18b94c66', 33, 'male', 'ace6b7485829d6efaff16b30121d672a:fba7a55144950dd18bb8124ef1fe4900', '74d45d29f69a09d0787e19314224ba7d:b5303244a02facf18e7310e3f7528ffd31fb4523ea25153255fb1ec013dd0a96', '41a53af6f6f2793e2c3423d6b2659afd:47e2fcc6128a94f68a51a4cc1ae5d98f', 30, 37, 'completed', 'new', '2026-09-21 14:28:46', 600.00, 0, 39, 1, '2026-09-21 06:28:46', '2026-09-21 06:43:39', NULL, NULL);

-- Ensure appointment_date is populated for these patients
UPDATE `patients` SET `appointment_date` = DATE(`created_at`) WHERE `clinic_id` = 30 AND `appointment_date` IS NULL;

-- ------------------------------------------------------------------------------
-- 9. Consultations (6 Consultations with Diagnoses & Prescriptions)
-- ------------------------------------------------------------------------------
INSERT IGNORE INTO `consultations` (`id`, `patient_id`, `chief_complaint`, `history`, `vitals`, `diagnosis_provisional`, `diagnosis_notes`, `tests_recommended`, `medications`, `doctor_advice`, `doctor_advice_status`, `follow_up_days`, `follow_up_instructions`, `follow_up_status`, `voice_transcript`, `ai_analysis`, `doctor_id`, `status`, `consultation_fees`, `created_at`, `updated_at`) VALUES
  (7524, 7524, 'Patient consultation', NULL, '{\"bp\":\"120 mmHg\",\"temperature\":\"115.7\",\"sugar\":\"\",\"weight\":\"60\",\"spo2\":\"100%\"}', 'Patient comes with a serious headache.', 'We are preferred to go to the MRI first.', '[{\"id\":1789732512131,\"name\":\"Chest X-Ray (PA View)\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":1},{\"id\":1789732513520,\"name\":\"CT Head Plain\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":2}]', '[{\"id\":1789732507425,\"name\":\"Syp Biq\",\"dosage\":\".5\",\"timing\":[\"morning\",\"afternoon\",\"evening\",\"night\"],\"duration\":\"3 Days\",\"foodRelation\":\"afterFood\",\"instructions\":\"This medicine has to be taken three times a day.\",\"status\":\"ACTIVE\",\"display_order\":1}]', '[{\"id\":\"adv_1789732522910\",\"text\":\"Take a rest and sleep properly.\",\"status\":\"ACTIVE\",\"display_order\":1}]', 'ACTIVE', 7, NULL, 'ACTIVE', '', NULL, 37, 'active', 500.00, '2026-09-18 11:53:40', '2026-09-18 11:55:28'),
  (7525, 7525, 'migrain', NULL, '{\"bp\":\"100\",\"temperature\":\"100.5\",\"sugar\":\"40\",\"weight\":\"60\",\"spo2\":\"80\"}', 'pagalkhane se bhag ke aaya tha ', 'vapas pagalkhane bhejna  hai ', '[{\"id\":1789733924296,\"name\":\"CT Scan Head\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":1},{\"id\":1789733926481,\"name\":\"MRI Brain\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":2},{\"id\":1789733927535,\"name\":\"USG Brain\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":3}]', '[{\"id\":1789733870907,\"name\":\"Tab Risperidone 0.5mg\",\"dosage\":\"1\",\"timing\":[\"morning\",\"afternoon\",\"evening\",\"night\"],\"duration\":\"5 Days\",\"foodRelation\":\"afterFood\",\"instructions\":\"pani kam pina\",\"status\":\"ACTIVE\",\"display_order\":1}]', '[{\"id\":\"adv_1789733982842\",\"text\":\"vapas chale jao pagalkhane\",\"status\":\"ACTIVE\",\"display_order\":1}]', 'ACTIVE', 3, 'report leekar aana', 'ACTIVE', '', NULL, 37, 'active', 500.00, '2026-09-18 12:15:37', '2026-09-18 12:20:12'),
  (7526, 7526, 'Patient consultation', NULL, '{\"bp\":\"120 mmHg\",\"temperature\":\"115.7\",\"sugar\":\"200 mg/dL\",\"weight\":\"60 kg\",\"spo2\":\"100%\"}', NULL, NULL, NULL, NULL, NULL, 'ACTIVE', NULL, NULL, 'ACTIVE', NULL, NULL, NULL, 'active', 500.00, '2026-09-18 12:37:07', '2026-09-18 12:37:07'),
  (7527, 7527, 'Patient consultation', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'ACTIVE', NULL, NULL, 'ACTIVE', NULL, NULL, NULL, 'active', 500.00, '2026-09-18 14:07:11', '2026-09-18 14:07:11'),
  (7528, 7524, 'Patient consultation', NULL, '{\"bp\":\"120 mmHg\",\"temperature\":\"115.7\",\"sugar\":\"\",\"weight\":\"60\",\"spo2\":\"100%\"}', 'Patient comes with a serious headache.', 'We are preferred to go to the MRI first.', '[{\"id\":1789732512131,\"name\":\"Chest X-Ray (PA View)\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":1},{\"id\":1789732513520,\"name\":\"CT Head Plain\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":2}]', '[{\"id\":1789732507425,\"name\":\"Syp Biq\",\"dosage\":\".5\",\"timing\":[\"morning\",\"afternoon\",\"evening\",\"night\"],\"duration\":\"3 Days\",\"foodRelation\":\"afterFood\",\"instructions\":\"This medicine has to be taken three times a day.\",\"status\":\"ACTIVE\",\"display_order\":1},{\"id\":1789970969964,\"name\":\"Azithromycin 500mg\",\"dosage\":\"1 Tablet\",\"timing\":[\"morning\"],\"duration\":\"3 Days\",\"foodRelation\":\"afterFood\",\"instructions\":\"1/2 tab hs x 4 days then 1/2 tab bd for 4 days then 1/2- 1 tab for x 4 day7s then 1 tab bd \",\"status\":\"ACTIVE\",\"display_order\":2}]', '[{\"id\":\"adv_1789732522910\",\"text\":\"Take a rest and sleep properly.\",\"status\":\"ACTIVE\",\"display_order\":1}]', 'ACTIVE', 7, NULL, 'ACTIVE', '', NULL, 37, 'active', NULL, '2026-09-21 06:09:34', '2026-09-21 06:09:34'),
  (7529, 7528, 'asfjshkfjhsdf', NULL, NULL, '5th4t4rtb', '45t4t5t', '[{\"id\":1789972259631,\"name\":\"CT Head with 3D Reconstruction\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":1},{\"id\":1789972276270,\"name\":\"CT Scan Head\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":2},{\"id\":1789972281349,\"name\":\"MRI Brain\",\"category\":\"imaging\",\"status\":\"ACTIVE\",\"display_order\":3}]', '[{\"id\":1789972248650,\"name\":\"Calibrain Neo Drops\",\"dosage\":\"OD\",\"timing\":[\"morning\",\"night\",\"evening\"],\"duration\":\"1 Days\",\"foodRelation\":\"afterFood\",\"instructions\":\"k34rhkrtki\",\"status\":\"ACTIVE\",\"display_order\":1},{\"id\":1789973013929,\"name\":\"Syp Biq\",\"dosage\":\"5 ml\",\"timing\":[\"morning\"],\"duration\":\"1 Days\",\"foodRelation\":\"afterFood\",\"instructions\":\"hfhtd\",\"status\":\"ACTIVE\",\"display_order\":2}]', '[{\"id\":\"adv_1789972318882\",\"text\":\"w\",\"status\":\"ACTIVE\",\"display_order\":1}]', 'ACTIVE', 7, NULL, 'ACTIVE', '', NULL, 37, 'active', 600.00, '2026-09-21 06:28:46', '2026-09-21 06:43:37');

COMMIT;
SET FOREIGN_KEY_CHECKS = 1;
