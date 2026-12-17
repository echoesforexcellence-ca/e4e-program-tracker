// Shared data shapes used by both the browser app and the API function.

export type ProgramType = "cohort" | "girls_workshop" | "boys_workshop";
export type ParticipantStatus = "registered" | "waitlist" | "withdrawn";
export type AttendanceStatus = "present" | "absent" | "excused";

export const PROGRAM_TYPE_LABELS: Record<ProgramType, string> = {
  cohort: "Cohort program",
  girls_workshop: "One-day girls' workshop",
  boys_workshop: "One-day boys' workshop",
};

export const PARTICIPANT_STATUS_LABELS: Record<ParticipantStatus, string> = {
  registered: "Registered",
  waitlist: "Waitlist",
  withdrawn: "Withdrawn",
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  excused: "Excused",
};

/** Participant roles used in cohort sessions, in display order. */
export const ROLES = [
  { key: "chair", label: "Chair" },
  { key: "timer", label: "Timer" },
  { key: "table_topics_leader", label: "Table Topics Leader" },
  { key: "general_evaluator", label: "General Evaluator" },
  { key: "jokester", label: "Jokester" },
] as const;
export type RoleKey = (typeof ROLES)[number]["key"];

export interface Program {
  id: number;
  type: ProgramType;
  name: string;
  location: string;
  start_date: string | null; // YYYY-MM-DD
  end_date: string | null;
  e4e_lead: string;
  session_count: number;
  notes: string;
  grant_id: number | null;
}

/** A grant can fund one or more programs. */
export interface Grant {
  id: number;
  name: string;
  provider: string;
  amount: number | null;
  received: number | null;
  end_date: string | null;
  report_due: string | null;
  report_submitted: string | null; // date the final report was submitted
  completed_on: string | null; // date the grant was closed out
  notes: string;
  programs: { id: number; name: string }[];
}

export const grantLabel = (g: Pick<Grant, "name" | "provider">) =>
  g.name && g.provider && g.name !== g.provider ? `${g.name} (${g.provider})` : g.name || g.provider;

export interface ProgramSummary extends Program {
  registered_count: number;
  grant: Grant | null;
}

export interface Participant {
  id: number;
  program_id: number;
  first_name: string;
  last_initial: string;
  status: ParticipantStatus;
  registered_on: string | null;
  participant_email: string;
  parent_email: string;
}

export interface Session {
  id: number;
  program_id: number;
  number: number;
  session_date: string | null;
  facilitators: string[];
  youth_mentors: string[];
  guest_speaker_name: string;
  guest_speaker_topic: string;
  roles: Partial<Record<RoleKey, number | null>>;
  notes: string;
}

export interface AttendanceRecord {
  session_id: number;
  participant_id: number;
  status: AttendanceStatus;
  note: string;
}

export interface ProgramDetail {
  program: Program;
  participants: Participant[];
  sessions: Session[];
  attendance: AttendanceRecord[];
  grant: Grant | null;
}

export const isWorkshop = (type: ProgramType) => type !== "cohort";

export const displayName = (p: Pick<Participant, "first_name" | "last_initial">) =>
  p.last_initial ? `${p.first_name} ${p.last_initial}.` : p.first_name;
