-- Programs: a cohort program (7 or 8 sessions) or a one-day workshop (1 session).
CREATE TABLE programs (
  id SERIAL PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('cohort', 'girls_workshop', 'boys_workshop')),
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  start_date DATE,
  end_date DATE,
  e4e_lead TEXT NOT NULL DEFAULT '',
  session_count INTEGER NOT NULL DEFAULT 8 CHECK (session_count BETWEEN 1 AND 8),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Participants are stored as first name + last initial only, for privacy.
CREATE TABLE participants (
  id SERIAL PRIMARY KEY,
  program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_initial TEXT NOT NULL DEFAULT '' CHECK (char_length(last_initial) <= 1),
  status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'waitlist', 'withdrawn')),
  registered_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX participants_program_idx ON participants(program_id);

-- Sessions: numbered 1..session_count. Roles map a role key to a participant id.
CREATE TABLE sessions (
  id SERIAL PRIMARY KEY,
  program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number BETWEEN 1 AND 8),
  session_date DATE,
  facilitators JSONB NOT NULL DEFAULT '[]',
  youth_mentors JSONB NOT NULL DEFAULT '[]',
  guest_speaker_name TEXT NOT NULL DEFAULT '',
  guest_speaker_topic TEXT NOT NULL DEFAULT '',
  roles JSONB NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, number)
);

-- Attendance per participant per session. "note" holds the "please specify" text for Excused.
CREATE TABLE attendance (
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  participant_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
  note TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, participant_id)
);
