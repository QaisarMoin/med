-- performance_indexes.sql
-- Run this on the production database to maximize the capability of UNION ALL queries

-- 1. Combined/Composite Index for Queue fetching under high load
CREATE INDEX idx_combined_queue ON patients(clinic_id, queue_entered_at, created_at, status);

-- 2. Dedicated Index on created_at for fast date range filtering
CREATE INDEX idx_created_at ON patients(created_at);

-- Output success message
SELECT 'Performance Indexes have been successfully created!' as status;
