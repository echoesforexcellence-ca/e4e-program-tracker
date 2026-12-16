import type { AttendanceRecord, AttendanceStatus, ProgramDetail } from "./model.js";

export interface Counts {
  present: number;
  absent: number;
  excused: number;
}

const empty = (): Counts => ({ present: 0, absent: 0, excused: 0 });

/** Attendance lookup and totals for one program. */
export function attendanceStats(d: ProgramDetail) {
  const byKey = new Map<string, AttendanceRecord>();
  const byParticipant = new Map<number, Counts>();
  const bySession = new Map<number, Counts>();
  for (const a of d.attendance) {
    byKey.set(`${a.session_id}:${a.participant_id}`, a);
    const p = byParticipant.get(a.participant_id) ?? empty();
    p[a.status as AttendanceStatus]++;
    byParticipant.set(a.participant_id, p);
    const s = bySession.get(a.session_id) ?? empty();
    s[a.status as AttendanceStatus]++;
    bySession.set(a.session_id, s);
  }
  return {
    get: (sessionId: number, participantId: number) => byKey.get(`${sessionId}:${participantId}`),
    participant: (id: number) => byParticipant.get(id) ?? empty(),
    session: (id: number) => bySession.get(id) ?? empty(),
  };
}

/** "75%": present out of present + absent. Excused sessions don't count against the rate. */
export function attendanceRate(c: Counts): string {
  const counted = c.present + c.absent;
  return counted ? `${Math.round((c.present / counted) * 100)}%` : "";
}
