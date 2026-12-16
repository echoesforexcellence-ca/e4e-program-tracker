import { useState, type FormEvent } from "react";
import { PROGRAM_TYPE_LABELS, type Program, type ProgramType } from "../shared/model";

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
      grant_provider: f.get("grant_provider"),
      grant_amount: f.get("grant_amount") || null,
      grant_received: f.get("grant_received") || null,
      grant_end_date: f.get("grant_end_date") || null,
      grant_report_due: f.get("grant_report_due") || null,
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
      <fieldset className="span-2 grant-fields">
        <legend>Grant</legend>
        <label>
          Grant provider
          <input name="grant_provider" defaultValue={initial?.grant_provider} />
        </label>
        <label>
          Grant amount ($)
          <input name="grant_amount" inputMode="decimal" defaultValue={initial?.grant_amount ?? ""} placeholder="0.00" />
        </label>
        <label>
          Grant funds received ($)
          <input name="grant_received" inputMode="decimal" defaultValue={initial?.grant_received ?? ""} placeholder="0.00" />
        </label>
        <label>
          Grant end date
          <input name="grant_end_date" type="date" defaultValue={initial?.grant_end_date ?? ""} />
        </label>
        <label>
          Final report due
          <input name="grant_report_due" type="date" defaultValue={initial?.grant_report_due ?? ""} />
        </label>
      </fieldset>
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
