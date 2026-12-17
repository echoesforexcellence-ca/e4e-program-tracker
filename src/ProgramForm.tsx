import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
import { formatMoney } from "./format";
import { PROGRAM_TYPE_LABELS, grantLabel, type Grant, type Program, type ProgramType } from "../shared/model";

export function ProgramForm({
  initial,
  onSave,
  onCancel,
  saveLabel,
}: {
  initial?: Program;
  onSave: (values: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
  saveLabel: string;
}) {
  const [type, setType] = useState<ProgramType>(initial?.type ?? "cohort");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isCohort = type === "cohort";
  const [grants, setGrants] = useState<Grant[] | null>(null);
  useEffect(() => {
    api.listGrants().then(setGrants, () => setGrants([]));
  }, []);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const values: Record<string, unknown> = {
      type,
      name: f.get("name"),
      location: f.get("location"),
      start_date: f.get("start_date") || null,
      end_date: isCohort ? f.get("end_date") || null : f.get("start_date") || null,
      e4e_lead: f.get("e4e_lead"),
      session_count: isCohort ? Number(f.get("session_count")) : 1,
      notes: f.get("notes"),
      grant_id: f.get("grant_id") ? Number(f.get("grant_id")) : null,
    };
    if (initial && isCohort && Number(values.session_count) < initial.session_count) {
      const ok = window.confirm(
        `Reducing to ${values.session_count} sessions deletes session ${Number(values.session_count) + 1}` +
          `${initial.session_count - Number(values.session_count) > 1 ? " and later" : ""}, including its attendance. Continue?`,
      );
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(values);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form-grid" onSubmit={submit}>
      {error && <p className="error span-2">{error}</p>}
      <label>
        Program type
        <select value={type} onChange={(e) => setType(e.target.value as ProgramType)}>
          {Object.entries(PROGRAM_TYPE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Program name
        <input name="name" required defaultValue={initial?.name} placeholder="e.g. Spring 2027 Cohort" />
      </label>
      <label>
        Location / school
        <input name="location" defaultValue={initial?.location} />
      </label>
      <label>
        E4E lead
        <input name="e4e_lead" defaultValue={initial?.e4e_lead} />
      </label>
      <label>
        {isCohort ? "Start date" : "Workshop date"}
        <input name="start_date" type="date" defaultValue={initial?.start_date ?? ""} />
      </label>
      {isCohort && (
        <label>
          End date
          <input name="end_date" type="date" defaultValue={initial?.end_date ?? ""} />
        </label>
      )}
      {isCohort && (
        <label>
          Number of sessions
          <select name="session_count" defaultValue={initial?.type === "cohort" ? initial.session_count : 8}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      <label className="span-2">
        Grant funding this program
        <select name="grant_id" defaultValue={initial?.grant_id ?? ""}>
          <option value="">No grant</option>
          {(grants ?? []).map((g) => (
            <option key={g.id} value={g.id}>
              {grantLabel(g)}
              {g.amount !== null ? ` · ${formatMoney(g.amount)}` : ""}
              {g.completed_on ? " · completed" : ""}
            </option>
          ))}
        </select>
        <span className="muted small">
          One grant can fund several programs. Add or edit grants on the <a href="#/grants">Grants page</a>.
        </span>
      </label>
      <label className="span-2">
        Notes
        <textarea name="notes" rows={2} defaultValue={initial?.notes} />
      </label>
      <div className="span-2 actions">
        <button className="primary" disabled={busy}>{busy ? "Saving…" : saveLabel}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
