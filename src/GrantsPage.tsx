import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
import { formatDate, formatMoney } from "./format";
import { GrantStatusText } from "./GrantSummary";
import { grantLabel, type Grant } from "../shared/model";

const today = () => new Date().toLocaleDateString("en-CA");

export function GrantsPage() {
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<number | "new" | null>(null);

  const load = () => api.listGrants().then(setGrants, (e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  const remove = async (g: Grant) => {
    const linked = g.programs.length
      ? ` It will be removed from ${g.programs.map((p) => p.name).join(", ")}; those programs are kept.`
      : "";
    if (!window.confirm(`Delete the grant “${grantLabel(g)}”?${linked}`)) return;
    try {
      await api.deleteGrant(g.id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>Grants</h1>
        <span className="spacer" />
        <button className="primary" onClick={() => setEditing("new")}>+ New grant</button>
      </div>
      <p className="muted small">
        One grant can fund several programs: link a program to a grant with “Edit details” on the program. Once the
        final report is submitted or the grant is completed, it stops showing as due or overdue.
      </p>
      {error && <p className="error">{error}</p>}
      {editing === "new" && (
        <GrantForm
          onCancel={() => setEditing(null)}
          onSave={async (values) => {
            await api.createGrant(values);
            setEditing(null);
            await load();
          }}
        />
      )}
      {grants === null && !error && <p className="muted">Loading…</p>}
      {grants?.length === 0 && editing !== "new" && <p className="muted">No grants yet.</p>}
      <div className="grant-list">
        {grants?.map((g) =>
          editing === g.id ? (
            <GrantForm
              key={g.id}
              initial={g}
              onCancel={() => setEditing(null)}
              onSave={async (values) => {
                await api.updateGrant(g.id, values);
                setEditing(null);
                await load();
              }}
            />
          ) : (
            <div key={g.id} className={`card grant-card ${g.completed_on ? "completed" : ""}`}>
              <div className="page-head" style={{ margin: 0 }}>
                <div>
                  <h3>{g.name || g.provider}</h3>
                  {g.name && g.provider && g.name !== g.provider && <div className="muted">{g.provider}</div>}
                </div>
                <span className="spacer" />
                <button onClick={() => setEditing(g.id)}>Edit</button>
                <button className="danger" onClick={() => remove(g)}>Delete</button>
              </div>
              <div className="facts">
                {g.amount !== null && <span>{formatMoney(g.amount)} total</span>}
                {g.received !== null && <span>{formatMoney(g.received)} received</span>}
                {g.amount !== null && g.received !== null && g.amount > g.received && (
                  <span>{formatMoney(g.amount - g.received)} still to come</span>
                )}
                {g.end_date && <span>Ends {formatDate(g.end_date)}</span>}
                {g.report_due && <span>Final report due {formatDate(g.report_due)}</span>}
              </div>
              <GrantStatusText grant={g} className="small" />
              <div className="small" style={{ marginTop: "0.4rem" }}>
                Funds:{" "}
                {g.programs.length === 0 ? (
                  <span className="muted">no programs linked yet</span>
                ) : (
                  g.programs.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && ", "}
                      <a href={`#/program/${p.id}`}>{p.name}</a>
                    </span>
                  ))
                )}
              </div>
              {g.notes && <p className="small">{g.notes}</p>}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function GrantForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Grant;
  onSave: (values: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => (f.get(k) as string) || null;
    setBusy(true);
    setError("");
    try {
      await onSave({
        name: f.get("name"),
        provider: f.get("provider"),
        amount: get("amount"),
        received: get("received"),
        end_date: get("end_date"),
        report_due: get("report_due"),
        report_submitted: get("report_submitted"),
        completed_on: get("completed_on"),
        notes: f.get("notes"),
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Lets "Mark as done today" fill a date field without leaving the form.
  const fillToday = (form: HTMLFormElement | null, field: string) => {
    const input = form?.elements.namedItem(field) as HTMLInputElement | null;
    if (input) input.value = today();
  };

  return (
    <form className="card form-grid" onSubmit={submit}>
      {error && <p className="error span-2">{error}</p>}
      <label>
        Grant name
        <input name="name" defaultValue={initial?.name} placeholder="e.g. Shoot for Peace" />
      </label>
      <label>
        Grant provider
        <input name="provider" defaultValue={initial?.provider} />
      </label>
      <label>
        Total grant amount ($)
        <input name="amount" inputMode="decimal" defaultValue={initial?.amount ?? ""} placeholder="0.00" />
      </label>
      <label>
        Grant funds received ($)
        <input name="received" inputMode="decimal" defaultValue={initial?.received ?? ""} placeholder="0.00" />
      </label>
      <label>
        Grant end date
        <input name="end_date" type="date" defaultValue={initial?.end_date ?? ""} />
      </label>
      <label>
        Final report due
        <input name="report_due" type="date" defaultValue={initial?.report_due ?? ""} />
      </label>
      <label>
        Final report submitted on
        <span className="row">
          <input name="report_submitted" type="date" defaultValue={initial?.report_submitted ?? ""} />
          <button type="button" onClick={(e) => fillToday(e.currentTarget.form, "report_submitted")}>Today</button>
        </span>
      </label>
      <label>
        Grant completed on
        <span className="row">
          <input name="completed_on" type="date" defaultValue={initial?.completed_on ?? ""} />
          <button type="button" onClick={(e) => fillToday(e.currentTarget.form, "completed_on")}>Today</button>
        </span>
      </label>
      <label className="span-2">
        Notes
        <textarea name="notes" rows={2} defaultValue={initial?.notes} />
      </label>
      <div className="span-2 actions">
        <button className="primary" disabled={busy}>{busy ? "Saving…" : initial ? "Save grant" : "Create grant"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
