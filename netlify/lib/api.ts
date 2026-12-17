// API logic, kept separate from the Netlify Function wrapper so it can be tested
// against a local database.
import type { SQL } from "waddler";
import {
  ROLES,
  type AttendanceStatus,
  type ParticipantStatus,
  type ProgramType,
} from "../../shared/model.js";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface ApiResult {
  status: number;
  body: unknown;
}

type Body = Record<string, unknown>;

const PROGRAM_TYPES: ProgramType[] = ["cohort", "girls_workshop", "boys_workshop"];
const PARTICIPANT_STATUSES: ParticipantStatus[] = ["registered", "waitlist", "withdrawn"];
const ATTENDANCE_STATUSES: AttendanceStatus[] = ["present", "absent", "excused"];
const ROLE_KEYS = ROLES.map((r) => r.key) as string[];

// ---------- input helpers ----------

function text(body: Body, key: string, max = 200): string {
  const v = body[key];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new HttpError(400, `${key} must be text`);
  return v.trim().slice(0, max);
}

function requiredText(body: Body, key: string, label: string, max = 200): string {
  const v = text(body, key, max);
  if (!v) throw new HttpError(400, `${label} is required`);
  return v;
}

function date(body: Body, key: string): string | null {
  const v = body[key];
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    throw new HttpError(400, `${key} must be a date (YYYY-MM-DD)`);
  }
  return v;
}

function email(body: Body, key: string, label: string): string {
  const v = text(body, key, 254).toLowerCase();
  if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new HttpError(400, `${label} doesn't look like an email address`);
  return v;
}

function optionalId(body: Body, key: string): number | null {
  const v = body[key];
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${key} is invalid`);
  return n;
}

async function assertGrantExists(sql: SQL, grantId: number | null) {
  if (grantId === null) return;
  const [g] = await sql`SELECT id FROM grants WHERE id = ${grantId}`;
  if (!g) throw new HttpError(400, "That grant no longer exists");
}

function money(body: Body, key: string, label: string): number | null {
  const v = body[key];
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n >= 1e10) throw new HttpError(400, `${label} must be a dollar amount`);
  return Math.round(n * 100) / 100;
}

function oneOf<T extends string>(body: Body, key: string, allowed: T[], fallback?: T): T {
  const v = body[key] ?? fallback;
  if (typeof v !== "string" || !allowed.includes(v as T)) {
    throw new HttpError(400, `${key} must be one of: ${allowed.join(", ")}`);
  }
  return v as T;
}

function nameList(body: Body, key: string): string[] {
  const v = body[key];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new HttpError(400, `${key} must be a list`);
  return v
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 30);
}

function id(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(404, "Not found");
  return n;
}

function sessionCountFor(type: ProgramType, body: Body): number {
  if (type !== "cohort") return 1;
  const n = Number(body.session_count ?? 8);
  if (!Number.isInteger(n) || n < 1 || n > 8) {
    throw new HttpError(400, "Number of sessions must be between 1 and 8");
  }
  return n;
}

// ---------- column lists (dates as text so they stay YYYY-MM-DD) ----------

const PROGRAM_COLS = (sql: SQL) => sql.raw(
  `id, type, name, location, start_date::text AS start_date, end_date::text AS end_date,
   e4e_lead, session_count, notes, grant_id`,
);
const GRANT_COLS = (sql: SQL) => sql.raw(
  `g.id, g.name, g.provider, g.amount::float8 AS amount, g.received::float8 AS received,
   g.end_date::text AS end_date, g.report_due::text AS report_due,
   g.report_submitted::text AS report_submitted, g.completed_on::text AS completed_on, g.notes`,
);
const PARTICIPANT_COLS = (sql: SQL) => sql.raw(
  `id, program_id, first_name, last_initial, status, registered_on::text AS registered_on,
   participant_email, parent_email`,
);
const SESSION_COLS = (sql: SQL) => sql.raw(
  `id, program_id, number, session_date::text AS session_date, facilitators, youth_mentors,
   guest_speaker_name, guest_speaker_topic, roles, notes`,
);

// ---------- handlers ----------

async function getGrant(sql: SQL, grantId: number | null) {
  if (!grantId) return null;
  const [grant] = await sql`SELECT ${GRANT_COLS(sql)} FROM grants g WHERE g.id = ${grantId}`;
  if (!grant) return null;
  const programs = await sql`
    SELECT id, name FROM programs WHERE grant_id = ${grantId} ORDER BY start_date NULLS LAST, id`;
  return { ...grant, programs };
}

async function listGrants(sql: SQL) {
  const grants = await sql<{ id: number }>`
    SELECT ${GRANT_COLS(sql)} FROM grants g
    ORDER BY g.sort_order NULLS FIRST, g.id DESC`;
  const links = await sql<{ id: number; name: string; grant_id: number }>`
    SELECT id, name, grant_id FROM programs WHERE grant_id IS NOT NULL ORDER BY start_date NULLS LAST, id`;
  return grants.map((g) => ({
    ...g,
    programs: links.filter((l) => l.grant_id === g.id).map(({ id, name }) => ({ id, name })),
  }));
}

function grantFields(body: Body) {
  const amount = money(body, "amount", "Grant amount");
  const received = money(body, "received", "Grant funds received");
  const name = text(body, "name");
  const provider = text(body, "provider");
  if (!name && !provider) throw new HttpError(400, "Give the grant a name or a provider");
  return {
    name,
    provider,
    amount,
    received,
    end_date: date(body, "end_date"),
    report_due: date(body, "report_due"),
    report_submitted: date(body, "report_submitted"),
    completed_on: date(body, "completed_on"),
    notes: text(body, "notes", 2000),
  };
}

async function getProgramDetail(sql: SQL, programId: number) {
  const [program] = await sql<{ grant_id: number | null }>`SELECT ${PROGRAM_COLS(sql)} FROM programs WHERE id = ${programId}`;
  if (!program) throw new HttpError(404, "Program not found");
  const participants = await sql`
    SELECT ${PARTICIPANT_COLS(sql)} FROM participants
    WHERE program_id = ${programId}
    ORDER BY lower(first_name), lower(last_initial), id`;
  const sessions = await sql`
    SELECT ${SESSION_COLS(sql)} FROM sessions WHERE program_id = ${programId} ORDER BY number`;
  const attendance = await sql`
    SELECT a.session_id, a.participant_id, a.status, a.note
    FROM attendance a JOIN sessions s ON s.id = a.session_id
    WHERE s.program_id = ${programId}`;
  const grant = await getGrant(sql, program.grant_id);
  return { program, participants, sessions, attendance, grant };
}

/** Make sure sessions 1..count exist, and remove any numbered above count. */
async function syncSessions(sql: SQL, programId: number, count: number) {
  await sql`DELETE FROM sessions WHERE program_id = ${programId} AND number > ${count}`;
  for (let n = 1; n <= count; n++) {
    await sql`
      INSERT INTO sessions (program_id, number) VALUES (${programId}, ${n})
      ON CONFLICT (program_id, number) DO NOTHING`;
  }
}

/** For one-day workshops the single session is on the program's start date. */
async function syncWorkshopDate(sql: SQL, programId: number, type: ProgramType, start: string | null) {
  if (type === "cohort") return;
  await sql`UPDATE sessions SET session_date = ${start}::date WHERE program_id = ${programId} AND number = 1`;
}

function programFields(body: Body) {
  const type = oneOf(body, "type", PROGRAM_TYPES);
  const start_date = date(body, "start_date");
  let end_date = date(body, "end_date");
  if (type !== "cohort") end_date = end_date ?? start_date;
  if (start_date && end_date && end_date < start_date) {
    throw new HttpError(400, "End date can't be before the start date");
  }
  return {
    type,
    name: requiredText(body, "name", "Program name"),
    location: text(body, "location"),
    start_date,
    end_date,
    e4e_lead: text(body, "e4e_lead"),
    session_count: sessionCountFor(type, body),
    notes: text(body, "notes", 2000),
    grant_id: optionalId(body, "grant_id"),
  };
}

async function participantProgram(sql: SQL, participantId: number): Promise<number> {
  const [row] = await sql<{ program_id: number }>`
    SELECT program_id FROM participants WHERE id = ${participantId}`;
  if (!row) throw new HttpError(404, "Participant not found");
  return row.program_id;
}

async function sessionProgram(sql: SQL, sessionId: number): Promise<number> {
  const [row] = await sql<{ program_id: number }>`
    SELECT program_id FROM sessions WHERE id = ${sessionId}`;
  if (!row) throw new HttpError(404, "Session not found");
  return row.program_id;
}

async function assertParticipantsInProgram(sql: SQL, programId: number, ids: number[]) {
  if (ids.length === 0) return;
  const rows = await sql<{ id: number }>`
    SELECT id FROM participants
    WHERE program_id = ${programId}
      AND id IN (SELECT (jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))::int)`;
  if (rows.length !== new Set(ids).size) {
    throw new HttpError(400, "Every participant must belong to this program");
  }
}

/**
 * Routes an API call. `path` is the part after /api, e.g. "/programs/3".
 */
export async function handleApi(sql: SQL, method: string, path: string, body: Body): Promise<ApiResult> {
  const parts = path.split("/").filter(Boolean);
  const [resource, rawId, sub] = parts;
  const ok = (b: unknown, status = 200): ApiResult => ({ status, body: b });

  // ----- programs -----
  if (resource === "programs" && !rawId) {
    if (method === "GET") {
      const grants = await listGrants(sql);
      const rows = await sql<{ grant_id: number | null }>`
        SELECT ${PROGRAM_COLS(sql)},
          (SELECT count(*)::int FROM participants p
             WHERE p.program_id = programs.id AND p.status = 'registered') AS registered_count
        FROM programs
        ORDER BY sort_order NULLS FIRST, start_date DESC NULLS FIRST, id DESC`;
      return ok(rows.map((r) => ({ ...r, grant: grants.find((g) => g.id === r.grant_id) ?? null })));
    }
    if (method === "POST") {
      const f = programFields(body);
      await assertGrantExists(sql, f.grant_id);
      const [row] = await sql<{ id: number }>`
        INSERT INTO programs (type, name, location, start_date, end_date, e4e_lead, session_count, notes,
                              grant_id, sort_order)
        VALUES (${f.type}, ${f.name}, ${f.location}, ${f.start_date}::date, ${f.end_date}::date,
                ${f.e4e_lead}, ${f.session_count}, ${f.notes}, ${f.grant_id},
                (SELECT COALESCE(MIN(sort_order), 1) - 1 FROM programs))
        RETURNING id`;
      await syncSessions(sql, row.id, f.session_count);
      await syncWorkshopDate(sql, row.id, f.type, f.start_date);
      return ok(await getProgramDetail(sql, row.id), 201);
    }
  }

  // PUT /programs/order or /grants/order  { ids: [3, 1, 2] }  — saves a manual display order
  if ((resource === "programs" || resource === "grants") && rawId === "order" && method === "PUT") {
    const ids = body.ids;
    if (!Array.isArray(ids) || ids.some((x) => !Number.isInteger(x) || x <= 0) || new Set(ids).size !== ids.length) {
      throw new HttpError(400, "ids must be a list of ids");
    }
    const order = JSON.stringify(ids);
    if (resource === "programs") {
      await sql`
        UPDATE programs p SET sort_order = o.pos
        FROM (SELECT (value)::int AS id, ordinality::int AS pos
              FROM jsonb_array_elements_text(${order}::jsonb) WITH ORDINALITY) o
        WHERE p.id = o.id`;
    } else {
      await sql`
        UPDATE grants g SET sort_order = o.pos
        FROM (SELECT (value)::int AS id, ordinality::int AS pos
              FROM jsonb_array_elements_text(${order}::jsonb) WITH ORDINALITY) o
        WHERE g.id = o.id`;
    }
    return handleApi(sql, "GET", `/${resource}`, {});
  }

  if (resource === "programs" && rawId && !sub) {
    const programId = id(rawId);
    if (method === "GET") return ok(await getProgramDetail(sql, programId));
    if (method === "PUT") {
      const f = programFields(body);
      await assertGrantExists(sql, f.grant_id);
      const updated = await sql`
        UPDATE programs SET type = ${f.type}, name = ${f.name}, location = ${f.location},
          start_date = ${f.start_date}::date, end_date = ${f.end_date}::date, e4e_lead = ${f.e4e_lead},
          session_count = ${f.session_count}, notes = ${f.notes},
          grant_id = ${f.grant_id}, updated_at = NOW()
        WHERE id = ${programId} RETURNING id`;
      if (updated.length === 0) throw new HttpError(404, "Program not found");
      await syncSessions(sql, programId, f.session_count);
      await syncWorkshopDate(sql, programId, f.type, f.start_date);
      return ok(await getProgramDetail(sql, programId));
    }
    if (method === "DELETE") {
      await sql`DELETE FROM programs WHERE id = ${programId}`;
      return ok({ deleted: true });
    }
  }

  // ----- participants -----
  if (resource === "programs" && rawId && sub === "participants" && method === "POST") {
    const programId = id(rawId);
    const [program] = await sql`SELECT id FROM programs WHERE id = ${programId}`;
    if (!program) throw new HttpError(404, "Program not found");
    const first = requiredText(body, "first_name", "First name", 60);
    const initial = text(body, "last_initial", 1).toUpperCase();
    const status = oneOf(body, "status", PARTICIPANT_STATUSES, "registered");
    const registered_on = date(body, "registered_on");
    const pEmail = email(body, "participant_email", "Participant email");
    const parentEmail = email(body, "parent_email", "Parent email");
    await sql`
      INSERT INTO participants (program_id, first_name, last_initial, status, registered_on, participant_email, parent_email)
      VALUES (${programId}, ${first}, ${initial}, ${status}, ${registered_on}::date, ${pEmail}, ${parentEmail})`;
    return ok(await getProgramDetail(sql, programId), 201);
  }

  if (resource === "participants" && rawId && !sub) {
    const participantId = id(rawId);
    const programId = await participantProgram(sql, participantId);
    if (method === "PUT") {
      const first = requiredText(body, "first_name", "First name", 60);
      const initial = text(body, "last_initial", 1).toUpperCase();
      const status = oneOf(body, "status", PARTICIPANT_STATUSES);
      const registered_on = date(body, "registered_on");
      const pEmail = email(body, "participant_email", "Participant email");
      const parentEmail = email(body, "parent_email", "Parent email");
      await sql`
        UPDATE participants SET first_name = ${first}, last_initial = ${initial},
          status = ${status}, registered_on = ${registered_on}::date,
          participant_email = ${pEmail}, parent_email = ${parentEmail}
        WHERE id = ${participantId}`;
      return ok(await getProgramDetail(sql, programId));
    }
    if (method === "DELETE") {
      await sql`DELETE FROM participants WHERE id = ${participantId}`;
      // Clear any roles that pointed at this participant.
      for (const key of ROLE_KEYS) {
        await sql`
          UPDATE sessions SET roles = roles - ${key}
          WHERE program_id = ${programId} AND (roles ->> ${key})::int = ${participantId}`;
      }
      return ok(await getProgramDetail(sql, programId));
    }
  }

  // ----- sessions -----
  if (resource === "sessions" && rawId && !sub && method === "PUT") {
    const sessionId = id(rawId);
    const programId = await sessionProgram(sql, sessionId);
    const rolesIn = (body.roles ?? {}) as Record<string, unknown>;
    if (typeof rolesIn !== "object" || Array.isArray(rolesIn)) throw new HttpError(400, "roles must be an object");
    const roles: Record<string, number> = {};
    for (const key of ROLE_KEYS) {
      const v = rolesIn[key];
      if (v === null || v === undefined || v === "") continue;
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid participant for ${key}`);
      roles[key] = n;
    }
    await assertParticipantsInProgram(sql, programId, Object.values(roles));
    await sql`
      UPDATE sessions SET
        session_date = ${date(body, "session_date")}::date,
        facilitators = ${JSON.stringify(nameList(body, "facilitators"))}::jsonb,
        youth_mentors = ${JSON.stringify(nameList(body, "youth_mentors"))}::jsonb,
        guest_speaker_name = ${text(body, "guest_speaker_name")},
        guest_speaker_topic = ${text(body, "guest_speaker_topic")},
        roles = ${JSON.stringify(roles)}::jsonb,
        notes = ${text(body, "notes", 2000)},
        updated_at = NOW()
      WHERE id = ${sessionId}`;
    return ok(await getProgramDetail(sql, programId));
  }

  // ----- attendance -----
  // PUT /sessions/:id/attendance  { participant_id, status|null, note }
  if (resource === "sessions" && rawId && sub === "attendance" && method === "PUT") {
    const sessionId = id(rawId);
    const programId = await sessionProgram(sql, sessionId);
    const participantId = Number(body.participant_id);
    if (!Number.isInteger(participantId)) throw new HttpError(400, "participant_id is required");
    await assertParticipantsInProgram(sql, programId, [participantId]);
    if (body.status === null || body.status === "") {
      await sql`DELETE FROM attendance WHERE session_id = ${sessionId} AND participant_id = ${participantId}`;
    } else {
      const status = oneOf(body, "status", ATTENDANCE_STATUSES);
      const note = status === "present" ? "" : text(body, "note", 300);
      await sql`
        INSERT INTO attendance (session_id, participant_id, status, note)
        VALUES (${sessionId}, ${participantId}, ${status}, ${note})
        ON CONFLICT (session_id, participant_id)
        DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, updated_at = NOW()`;
    }
    return ok(await getProgramDetail(sql, programId));
  }

  // POST /sessions/:id/mark-all-present  — marks every registered participant without a record as present
  if (resource === "sessions" && rawId && sub === "mark-all-present" && method === "POST") {
    const sessionId = id(rawId);
    const programId = await sessionProgram(sql, sessionId);
    await sql`
      INSERT INTO attendance (session_id, participant_id, status)
      SELECT ${sessionId}, p.id, 'present' FROM participants p
      WHERE p.program_id = ${programId} AND p.status = 'registered'
      ON CONFLICT (session_id, participant_id) DO NOTHING`;
    return ok(await getProgramDetail(sql, programId));
  }

  // ----- grants -----
  if (resource === "grants" && !rawId) {
    if (method === "GET") return ok(await listGrants(sql));
    if (method === "POST") {
      const g = grantFields(body);
      const [row] = await sql<{ id: number }>`
        INSERT INTO grants (name, provider, amount, received, end_date, report_due, report_submitted, completed_on, notes,
                            sort_order)
        VALUES (${g.name}, ${g.provider}, ${g.amount}::numeric, ${g.received}::numeric, ${g.end_date}::date,
                ${g.report_due}::date, ${g.report_submitted}::date, ${g.completed_on}::date, ${g.notes},
                (SELECT COALESCE(MIN(sort_order), 1) - 1 FROM grants))
        RETURNING id`;
      return ok(await getGrant(sql, row.id), 201);
    }
  }
  if (resource === "grants" && rawId && !sub) {
    const grantId = id(rawId);
    if (method === "PUT") {
      const g = grantFields(body);
      const updated = await sql`
        UPDATE grants SET name = ${g.name}, provider = ${g.provider}, amount = ${g.amount}::numeric,
          received = ${g.received}::numeric, end_date = ${g.end_date}::date, report_due = ${g.report_due}::date,
          report_submitted = ${g.report_submitted}::date, completed_on = ${g.completed_on}::date,
          notes = ${g.notes}, updated_at = NOW()
        WHERE id = ${grantId} RETURNING id`;
      if (updated.length === 0) throw new HttpError(404, "Grant not found");
      return ok(await getGrant(sql, grantId));
    }
    if (method === "DELETE") {
      await sql`DELETE FROM grants WHERE id = ${grantId}`;
      return ok({ deleted: true });
    }
  }

  // ----- full export -----
  if (resource === "export" && method === "GET") {
    const programs = await sql<{ id: number }>`
      SELECT id FROM programs ORDER BY sort_order NULLS FIRST, start_date DESC NULLS FIRST, id DESC`;
    const all = [];
    for (const p of programs) all.push(await getProgramDetail(sql, p.id));
    return ok(all);
  }

  throw new HttpError(404, "Not found");
}
