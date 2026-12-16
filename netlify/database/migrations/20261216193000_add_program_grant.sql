-- Grant funding details for each program.
ALTER TABLE programs ADD COLUMN grant_provider TEXT NOT NULL DEFAULT '';
ALTER TABLE programs ADD COLUMN grant_amount NUMERIC(12, 2) CHECK (grant_amount >= 0);
ALTER TABLE programs ADD COLUMN grant_received NUMERIC(12, 2) CHECK (grant_received >= 0);
ALTER TABLE programs ADD COLUMN grant_end_date DATE;
ALTER TABLE programs ADD COLUMN grant_report_due DATE;
