-- Optional contact emails so staff can invite participants (or their parents) to future programs.
ALTER TABLE participants ADD COLUMN participant_email TEXT NOT NULL DEFAULT '';
ALTER TABLE participants ADD COLUMN parent_email TEXT NOT NULL DEFAULT '';
