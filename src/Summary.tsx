import { formatDate } from "./format";
import { attendanceRate, type attendanceStats } from "../shared/stats";
import { ROLES, displayName, isWorkshop, type ProgramDetail } from "../shared/model";

type Stats = ReturnType<typeof attendanceStats>;
const LETTER = { present: "P", absent: "A", excused: "E" } as const;

export function Summary({ detail, stats }: { detail: ProgramDetail; stats: Stats }) {
  const workshop = isWorkshop(detail.program.type);
  const nameOf = (id: number | null | undefined) => {
    const p = detail.participants.find((x) => x.id === id);
    return p ? displayName(p) : "";
  };
  const people = detail.participants.filter(
    (p) => p.status === "registered" || detail.sessions.some((s) => stats.get(s.id, p.id)),
  );

  return (
    <section className="summary">
      <h2>Attendance</h2>
      <p className="muted small">P = Present, A = Absent, E = Excused (reason shown underneath). The rate is present out of present + absent, so excused sessions don’t lower it.</p>
      <div className="table-wrap">
        <table className="table grid">
          <thead>
            <tr>
              <th>Participant</th>
              {detail.sessions.map((s) => (
                <th key={s.id}>{workshop ? "Workshop" : `S${s.number}`}</th>
              ))}
              {!workshop && <th>Rate</th>}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td>
                  {displayName(p)}
                  {p.status !== "registered" && <span className="muted small"> ({p.status})</span>}
                </td>
                {detail.sessions.map((s) => {
                  const a = stats.get(s.id, p.id);
                  return (
                    <td key={s.id} className={a ? `cell ${a.status}` : "cell"} title={a?.note || undefined}>
                      {a ? LETTER[a.status] : ""}
                      {a?.note && <div className="cell-note">{a.note}</div>}
                    </td>
                  );
                })}
                {!workshop && <td>{attendanceRate(stats.participant(p.id))}</td>}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Present</th>
              {detail.sessions.map((s) => (
                <th key={s.id}>{stats.session(s.id).present}</th>
              ))}
              {!workshop && <th />}
            </tr>
          </tfoot>
        </table>
      </div>

      <h2>{workshop ? "Workshop details" : "Session details"}</h2>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {!workshop && <th>Session</th>}
              <th>Date</th>
              <th>Facilitators</th>
              <th>Youth mentors</th>
              <th>Guest speaker</th>
              {!workshop && ROLES.map((r) => <th key={r.key}>{r.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {detail.sessions.map((s) => (
              <tr key={s.id}>
                {!workshop && <td>{s.number}</td>}
                <td>{formatDate(s.session_date)}</td>
                <td>{s.facilitators.join(", ")}</td>
                <td>{s.youth_mentors.join(", ")}</td>
                <td>
                  {s.guest_speaker_name}
                  {s.guest_speaker_topic && <div className="muted small">{s.guest_speaker_topic}</div>}
                </td>
                {!workshop && ROLES.map((r) => <td key={r.key}>{nameOf(s.roles[r.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
