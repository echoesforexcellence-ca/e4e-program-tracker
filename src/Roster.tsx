import { useRef, useState, type FormEvent } from "react";
import { api } from "./api";
import { formatDate } from "./format";
import { attendanceRate, type attendanceStats } from "../shared/stats";
import {
  PARTICIPANT_STATUS_LABELS,
  displayName,
  type Participant,
  type ParticipantStatus,
  type ProgramDetail,
} from "../shared/model";

type Stats = ReturnType<typeof attendanceStats>;
type Mutate = (fn: () => Promise<ProgramDetail>) => Promise<void>;

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

export function Roster({ detail, stats, mutate }: { detail: ProgramDetail; stats: Stats; mutate: Mutate }) {
  const firstRef = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const programId = detail.program.id;
  const registered = detail.participants.filter((p) => p.status === "registered").length;

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      await mutate(() =>
        api.addParticipant(programId, {
          first_name: f.get("first_name"),
          last_initial: f.get("last_initial"),
          status: f.get("status"),
          registered_on: f.get("registered_on") || null,
        }),
      );
      (form.elements.namedItem("first_name") as HTMLInputElement).value = "";
      (form.elements.namedItem("last_initial") as HTMLInputElement).value = "";
      firstRef.current?.focus();
    } catch {
      /* error shown by mutate */
    }
  };

  return (
    <section>
      <form className="card inline-form" onSubmit={add}>
        <label>
          First name
          <input ref={firstRef} name="first_name" required maxLength={60} />
        </label>
        <label className="narrow">
          Last initial
          <input name="last_initial" maxLength={1} pattern="[A-Za-z]?" title="One letter" />
        </label>
        <label>
          Status
          <select name="status" defaultValue="registered">
            {Object.entries(PARTICIPANT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Registered on
          <input name="registered_on" type="date" defaultValue={today()} />
        </label>
        <button className="primary">Add participant</button>
      </form>
      <p className="muted small">
        For privacy, only first names and last initials are stored. {registered} registered
        {registered > 20 ? " (more than the usual 20)" : ""}.
      </p>

      {detail.participants.length === 0 ? (
        <p className="muted">No participants yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Status</th>
              <th>Registered on</th>
              <th>Present</th>
              <th>Absent</th>
              <th>Excused</th>
              <th>Rate</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {detail.participants.map((p) =>
              editingId === p.id ? (
                <EditRow key={p.id} p={p} mutate={mutate} done={() => setEditingId(null)} />
              ) : (
                <tr key={p.id} className={p.status !== "registered" ? "dim" : ""}>
                  <td>{displayName(p)}</td>
                  <td>
                    <select
                      value={p.status}
                      aria-label={`Status for ${displayName(p)}`}
                      onChange={(e) =>
                        mutate(() =>
                          api.updateParticipant(p.id, { ...p, status: e.target.value as ParticipantStatus }),
                        ).catch(() => {})
                      }
                    >
                      {Object.entries(PARTICIPANT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </td>
                  <td>{formatDate(p.registered_on)}</td>
                  <td>{stats.participant(p.id).present}</td>
                  <td>{stats.participant(p.id).absent}</td>
                  <td>{stats.participant(p.id).excused}</td>
                  <td>{attendanceRate(stats.participant(p.id))}</td>
                  <td className="row-actions">
                    <button className="link" onClick={() => setEditingId(p.id)}>Edit</button>
                    <button
                      className="link danger"
                      onClick={() => {
                        if (window.confirm(`Remove ${displayName(p)} and their attendance and roles? To keep their history, set their status to Withdrawn instead.`)) {
                          mutate(() => api.deleteParticipant(p.id)).catch(() => {});
                        }
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}

function EditRow({ p, mutate, done }: { p: Participant; mutate: Mutate; done: () => void }) {
  const [first, setFirst] = useState(p.first_name);
  const [initial, setInitial] = useState(p.last_initial);
  const [date, setDate] = useState(p.registered_on ?? "");
  const save = () =>
    mutate(() =>
      api.updateParticipant(p.id, { ...p, first_name: first, last_initial: initial, registered_on: date || null }),
    ).then(done, () => {});
  return (
    <tr>
      <td colSpan={2}>
        <input value={first} onChange={(e) => setFirst(e.target.value)} aria-label="First name" maxLength={60} />
        <input
          className="initial-input"
          value={initial}
          onChange={(e) => setInitial(e.target.value.slice(0, 1))}
          aria-label="Last initial"
        />
      </td>
      <td>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Registered on" />
      </td>
      <td colSpan={4} />
      <td className="row-actions">
        <button className="link" onClick={save}>Save</button>
        <button className="link" onClick={done}>Cancel</button>
      </td>
    </tr>
  );
}
