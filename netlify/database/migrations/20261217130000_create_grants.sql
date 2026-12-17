-- Grants become their own records so one grant can fund several programs,
-- and they get completion dates so finished grants stop showing as overdue.
CREATE TABLE grants (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT '',
  amount NUMERIC(12, 2) CHECK (amount >= 0),
  received NUMERIC(12, 2) CHECK (received >= 0),
  end_date DATE,
  report_due DATE,
  report_submitted DATE,
  completed_on DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  legacy_program_id INTEGER
);

ALTER TABLE programs ADD COLUMN grant_id INTEGER REFERENCES grants(id) ON DELETE SET NULL;

-- Move existing grant details into grant records and link them. Programs that entered the
-- same grant provider share one grant record (e.g. two programs funded by the same grant).
CREATE TEMP TABLE legacy_grant_keys AS
SELECT id AS program_id,
       CASE WHEN btrim(grant_provider) <> '' THEN 'p:' || lower(btrim(grant_provider)) ELSE 'id:' || id END AS key
FROM programs
WHERE grant_provider <> '' OR grant_amount IS NOT NULL OR grant_received IS NOT NULL
   OR grant_end_date IS NOT NULL OR grant_report_due IS NOT NULL;

INSERT INTO grants (name, provider, amount, received, end_date, report_due, legacy_program_id)
SELECT MAX(p.grant_provider), MAX(p.grant_provider), MAX(p.grant_amount), MAX(p.grant_received),
       MAX(p.grant_end_date), MAX(p.grant_report_due), MIN(p.id)
FROM programs p JOIN legacy_grant_keys k ON k.program_id = p.id
GROUP BY k.key;

UPDATE programs p SET grant_id = g.id
FROM legacy_grant_keys k
JOIN legacy_grant_keys first ON first.key = k.key
JOIN grants g ON g.legacy_program_id = first.program_id
WHERE p.id = k.program_id;

DROP TABLE legacy_grant_keys;

-- The old per-program grant columns are no longer used by the app (kept so nothing is lost).
