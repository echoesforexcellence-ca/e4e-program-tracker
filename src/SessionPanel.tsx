import { useState } from "react";
import { api } from "./api";
import { formatDate } from "./format";
import { NameList } from "./NameList";
import type { attendanceStats } from "../shared/stats";
import {
  ATTENDANCE_LABELS,
  ROLES,
  displayName,
  isWorkshop,
  type AttendanceStatus,
  type ProgramDetail,
  type RoleKey,
  type Session,
} from "../shared/model";

type Stats = ReturnType<typeof attendanceStats>;
type Mutate = (fn: () => Promise<ProgramDetail>) => Promise<void>;

export function SessionPanel({
  detail,
  session,
  stats,
  mutate,
}: {
  detail: ProgramDetail;
  session: Session;
  stats: Stats;
  mutate: Mutate;
}) {
  const workshop = isWorkshop(detail.program.type);
  const [form, setForm] = useState({
    session_date: session.session_date ?? "",
    facilitators: session.facilitators,
    youth_mentors: session.youth_mentors,
    guest_speaker_name: session.guest_speaker_name,
    guest_speaker_topic: session.guest_speaker_topic,
    roles: session.roles as Record<string, number | null | undefined>,
    notes: session.notes,
  });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDirty(true);
    setSaved(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      await mutate(() =>
        api.updateSession(session.id, {
          ...form,
          session_date: workshop ? detail.program.start_date : form.session_date || null,
        }),
      );
      setDirty(false);
      setSaved(true);
    } catch {
      /* shown by mutate */
    } finally {
      setSaving(false);
    }
  };

  const registered = detail.participants.filter((p) => p.status === "registered");
  // Show registered participants, plus anyone else who already has a record for this session.
  const attendees = detail.participants.filter((p) => p.status === "registered" || stats.get(session.id, p.id));
  const counts = stats.session(session.id);
  const unmarked = registered.filter((p) => !stats.get(session.id, p.id)).length;

  return (
    <div className="session-layout">
      <section className="card">
        <h2>{workshop ? `Workshop day${detail.program.start_date ? ` · ${formatDate(detail.program.start_date)}` : ""}` : `Session ${session.number}`}</h2>
        <div className="form-grid">
          {!workshop && (
            <label>
              Session date
              <input type="date" value={form.session_date} onChange={(e) => set("session_date", e.target.value)} />
            </label>
          )}
          <label>
            Guest speaker
            <input value={form.guest_speaker_name} onChange={(e) => set("guest_speaker_name", e.target.value)} />
          </label>
          <label>
            Guest speaker topic
            <input value={form.guest_speaker_topic} onChange={(e) => set("guest_speaker_topic", e.target.value)} />
          </label>
          <div className="span-2 two-col">
            <NameList label="Facilitators" names={form.facilitators} onChange={(n) => set("facilitators", n)} />
            <NameList label="Youth mentors" names={form.youth_mentors} onChange={(n) => set("youth_mentors", n)} />
          </div>
          {!workshop && (
            <fieldset className="span-2 roles">
              <legend>Participant roles</legend>
              {ROLES.map((r) => (
                <label key={r.key}>
                  {r.label}
                  <select
                    value={form.roles[r.key] ?? ""}
                    onChange={(e) =>
                      set("roles", { ...form.roles, [r.key as RoleKey]: e.target.value ? Number(e.target.value) : null })
                    }
                  >
                    <option value="">Not assigned</option>
                    {registered.map((p) => (
                      <option key={p.id} value={p.id}>{displayName(p)}</option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>
          )}
          <label className="span-2">
            Notes
            <textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
          </label>
        </div>
        <div className="actions">
          <button className="primary" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving…" : "Save session details"}
          </button>
          {dirty && <span className="muted small">Unsaved changes</span>}
          {saved && !dirty && <span className="ok small">Saved</span>}
        </div>
      </section>

      <section className="card">
        <div className="page-head">
          <h2>Attendance</h2>
          <span className="spacer" />
          <span className="small">
            {counts.present} present · {counts.absent} absent · {counts.excused} excused
            {unmarked ? ` · ${unmarked} not marked` : ""}
          </span>
        </div>
        {attendees.length === 0 ? (
          <p className="muted">Add participants on the Participants tab first.</p>
        ) : (
          <>
            <button disabled={!unmarked} onClick={() => mutate(() => api.markAllPresent(session.id)).catch(() => {})}>
              Mark everyone not yet marked as Present
            </button>
            <ul className="attendance-list">
              {attendees.map((p) => (
                <AttendanceRow
                  key={p.id}
                  name={displayName(p)}
                  status={stats.get(session.id, p.id)?.status}
                  note={stats.get(session.id, p.id)?.note ?? ""}
                  onSet={(status, note) =>
                    mutate(() => api.setAttendance(session.id, p.id, status, note)).catch(() => {})
                  }
                />
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function AttendanceRow({
  name,
  status,
  note,
  onSet,
}: {
  name: string;
  status: AttendanceStatus | undefined;
  note: string;
  onSet: (status: AttendanceStatus | null, note?: string) => void;
}) {
  const [draft, setDraft] = useState(note);
  return (
    <li className="attendance-row">
      <span className="name">{name}</span>
      <div className="seg" role="group" aria-label={`Attendance for ${name}`}>
        {(Object.keys(ATTENDANCE_LABELS) as AttendanceStatus[]).map((s) => (
          <button
            key={s}
            className={status === s ? `on ${s}` : ""}
            aria-pressed={status === s}
            onClick={() => onSet(status === s ? null : s, s === "excused" ? draft : "")}
          >
            {ATTENDANCE_LABELS[s]}
          </button>
        ))}
      </div>
      {status === "excused" && (
        <input
          className="specify"
          placeholder="Please specify"
          value={draft}
          maxLength={300}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== note && onSet("excused", draft)}
        />
      )}
    </li>
  );
}
