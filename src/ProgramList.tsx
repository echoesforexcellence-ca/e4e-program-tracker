import { useEffect, useState } from "react";
import { api } from "./api";
import { go } from "./router";
import { dateRange } from "./format";
import { ProgramForm } from "./ProgramForm";
import { PROGRAM_TYPE_LABELS, type ProgramSummary, type ProgramType } from "../shared/model";

export function ProgramList() {
  const [programs, setPrograms] = useState<ProgramSummary[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<ProgramType | "all">("all");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api.listPrograms().then(setPrograms, (e) => setError(e.message));
  }, []);

  const exportAll = async () => {
    setExporting(true);
    try {
      const all = await api.exportAll();
      const { exportAllPrograms } = await import("./exporters");
      await exportAllPrograms(all);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const shown = (programs ?? []).filter((p) => filter === "all" || p.type === filter);

  return (
    <div>
      <div className="page-head">
        <h1>Programs</h1>
        <span className="spacer" />
        <button onClick={exportAll} disabled={exporting || !programs?.length}>
          {exporting ? "Preparing…" : "Export all to Excel"}
        </button>
        <button className="primary" onClick={() => setCreating(true)}>+ New program</button>
      </div>
      {error && <p className="error">{error}</p>}
      {creating && (
        <ProgramForm
          saveLabel="Create program"
          onCancel={() => setCreating(false)}
          onSave={async (values) => {
            const d = await api.createProgram(values);
            go(`/program/${d.program.id}`);
          }}
        />
      )}
      <div className="filters">
        {(["all", "cohort", "girls_workshop", "boys_workshop"] as const).map((t) => (
          <button key={t} className={filter === t ? "chip active" : "chip"} onClick={() => setFilter(t)}>
            {t === "all" ? "All" : PROGRAM_TYPE_LABELS[t]}
          </button>
        ))}
      </div>
      {programs === null && !error && <p className="muted">Loading…</p>}
      {programs && shown.length === 0 && (
        <p className="muted">No programs yet. Click “New program” to add your first one.</p>
      )}
      <div className="program-grid">
        {shown.map((p) => (
          <a key={p.id} className="card program-card" href={`#/program/${p.id}`}>
            <span className={`badge ${p.type}`}>{PROGRAM_TYPE_LABELS[p.type]}</span>
            <h3>{p.name}</h3>
            <div className="muted">{dateRange(p.start_date, p.end_date)}</div>
            {p.location && <div className="muted">{p.location}</div>}
            <div className="small">
              {p.e4e_lead ? `Lead: ${p.e4e_lead} · ` : ""}
              {p.registered_count} registered
              {p.type === "cohort" ? ` · ${p.session_count} sessions` : ""}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
