-- Manual ordering of grants on the Grants page (lower number = shown first).
ALTER TABLE grants ADD COLUMN sort_order INTEGER;

UPDATE grants g SET sort_order = o.rn
FROM (
  SELECT id, row_number() OVER (ORDER BY (completed_on IS NOT NULL), report_due NULLS LAST, id DESC) AS rn FROM grants
) o
WHERE g.id = o.id;
