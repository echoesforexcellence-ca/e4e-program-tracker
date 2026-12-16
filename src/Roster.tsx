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
  const [copyNote, setCopyNote] = useState("");

  /** Copies the emails (participant and parent) of everyone marked Absent or Excused at least once. */
  const copyMissedEmails = async () => {
    const missed = detail.participants.filter((p) => {
      const c = stats.participant(p.id);
      return c.absent + c.excused > 0;
    });
    const emails = [...new Set(missed.flatMap((p) => [p.participant_email, p.parent_email]).filter(Boolean))];
    const noEmail = missed.filter((p) => !p.participant_email && !p.parent_email).map(displayName);
    if (missed.length === 0) return setCopyNote("Nobody has been marked Absent or Excused yet.");
    if (emails.length) {
      try {
        await navigator.clipboard.writeText(emails.join(", "));
      } catch {
        window.prompt("Copy these emails:", emails.join(", "));
      }
    }
    setCopyNote(
      `${missed.length} participant${missed.length === 1 ? "" : "s"} missed at least one session. ` +
        (emails.length ? `Copied ${emails.length} email${emails.length === 1 ? "" : "s"}; paste them into the BCC line of your email. ` : "") +
        (noEmail.length ? `No email on file for: ${noEmail.join(", ")}.` : ""),
    );
  };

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
          participant_email: f.get("participant_email"),
          parent_email: f.get("parent_email"),
        }),
      );
      for (const name of ["first_name", "last_initial", "participant_email", "parent_email"]) {
        (form.elements.namedItem(name) as HTMLInputElement).value = "";
      }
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
        <label>
          Participant email <span className="muted">(optional)</span>
          <input name="participant_email" type="email" autoComplete="off" />
        </label>
        <label>
          Parent email <span className="muted">(optional)</span>
          <input name="parent_email" type="email" autoComplete="off" />
        </label>
        <button className="primary">Add participant</button>
      </form>
      <div className="roster-tools">
        <p className="muted small">
          For privacy, only first names and last initials are stored. Emails are optional and are only used to
          invite participants to future programs. {registered} registered
          {registered > 20 ? " (more than the usual 20)" : ""}.
        </p>
        <span className="spacer" />
        <button onClick={copyMissedEmails}>Copy emails of anyone who missed a session</button>
      </div>
      {copyNote && <p className="notice small">{copyNote}</p>}

      {detail.participants.length === 0 ? (
        <p className="muted">No participants yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Status</th>
              <th>Registered on</th>
              <th>Emails</th>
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
                  <td className="small emails">
                    {p.participant_email && <div>{p.participant_email}</div>}
                    {p.parent_email && <div>Parent: {p.parent_email}</div>}
                  </td>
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
  const [pEmail, setPEmail] = useState(p.participant_email);
  const [parentEmail, setParentEmail] = useState(p.parent_email);
  const save = () =>
    mutate(() =>
      api.updateParticipant(p.id, {
        ...p,
        first_name: first,
        last_initial: initial,
        registered_on: date || null,
        participant_email: pEmail,
        parent_email: parentEmail,
      }),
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
      <td>
        <input type="email" value={pEmail} onChange={(e) => setPEmail(e.target.value)} placeholder="Participant email" aria-label="Participant email" />
        <input type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="Parent email" aria-label="Parent email" />
      </td>
      <td colSpan={4} />
      <td className="row-actions">
        <button className="link" onClick={save}>Save</button>
        <button className="link" onClick={done}>Cancel</button>
      </td>
    </tr>
  );
}
