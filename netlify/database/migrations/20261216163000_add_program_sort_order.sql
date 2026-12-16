-- Manual ordering of programs on the dashboard (lower number = shown first).
ALTER TABLE programs ADD COLUMN sort_order INTEGER;

UPDATE programs p SET sort_order = o.rn
FROM (
  SELECT id, row_number() OVER (ORDER BY start_date DESC NULLS FIRST, id DESC) AS rn FROM programs
) o
WHERE p.id = o.id;
