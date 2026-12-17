import { useEffect, useState } from "react";
import { api } from "./api";
import { go } from "./router";
import { dateRange } from "./format";
import { GrantStatusText } from "./GrantSummary";
import { ProgramForm } from "./ProgramForm";
import { PROGRAM_TYPE_LABELS, grantLabel, type ProgramSummary, type ProgramType } from "../shared/model";

export function ProgramList() {
  const [programs, setPrograms] = useState<ProgramSummary[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<ProgramType | "all">("all");
  const [exporting, setExporting] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);

  useEffect(() => {
    api.listPrograms().then(setPrograms, (e) => setError(e.message));
  }, []);

  const exportAll = async () => {
    setExporting(true);
    try {
      const [all, grants] = await Promise.all([api.exportAll(), api.listGrants()]);
      const { exportAllPrograms } = await import("./exporters");
      await exportAllPrograms(all, grants);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const shown = (programs ?? []).filter((p) => filter === "all" || p.type === filter);

  /** Saves a new order right away (the screen updates first, then the server confirms). */
  const saveOrder = async (ids: number[]) => {
    if (!programs) return;
    const byId = new Map(programs.map((p) => [p.id, p]));
    const previous = programs;
    setPrograms(ids.map((id) => byId.get(id)!));
    try {
      setPrograms(await api.reorderPrograms(ids));
    } catch (e) {
      setPrograms(previous);
      setError((e as Error).message);
    }
  };

  /** Move one step up or down among the programs currently shown (respects the filter). */
  const step = (id: number, dir: -1 | 1) => {
    if (!programs) return;
    const i = shown.findIndex((p) => p.id === id);
    const neighbour = shown[i + dir];
    if (!neighbour) return;
    const ids = programs.map((p) => p.id);
    const a = ids.indexOf(id);
    const b = ids.indexOf(neighbour.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    void saveOrder(ids);
  };

  /** Drag and drop: put the dragged program where the target is. */
  const dropOn = (targetId: number) => {
    if (!programs || dragId === null || dragId === targetId) return;
    const ids = programs.map((p) => p.id).filter((id) => id !== dragId);
    const from = programs.findIndex((p) => p.id === dragId);
    const to = programs.findIndex((p) => p.id === targetId);
    const at = ids.indexOf(targetId) + (from < to ? 1 : 0);
    ids.splice(at, 0, dragId);
    void saveOrder(ids);
  };

  return (
    <div>
      <div className="page-head">
        <h1>Programs</h1>
        <span className="spacer" />
        <button
          className={reordering ? "active-toggle" : ""}
          onClick={() => setReordering((v) => !v)}
          disabled={!programs || programs.length < 2}
        >
          {reordering ? "Done reordering" : "Reorder"}
        </button>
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
      {reordering && (
        <p className="notice small">
          Drag a program to a new spot, or use the arrows. The order saves automatically and is the same for everyone.
        </p>
      )}
      <div className="program-grid">
        {shown.map((p, i) => (
          <a
            key={p.id}
            className={[
              "card program-card",
              reordering ? "reorderable" : "",
              dragId === p.id ? "dragging" : "",
              overId === p.id && dragId !== p.id ? "drag-over" : "",
            ].join(" ")}
            href={`#/program/${p.id}`}
            draggable={reordering}
            onClick={(e) => reordering && e.preventDefault()}
            onDragStart={(e) => {
              setDragId(p.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              if (!reordering || dragId === null) return;
              e.preventDefault();
              setOverId(p.id);
            }}
            onDragLeave={() => setOverId((o) => (o === p.id ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              dropOn(p.id);
              setDragId(null);
              setOverId(null);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
          >
            {reordering && (
              <span className="order-controls">
                <span className="grip" aria-hidden="true">⠿</span>
                <button
                  type="button"
                  aria-label={`Move ${p.name} up`}
                  disabled={i === 0}
                  onClick={(e) => { e.preventDefault(); step(p.id, -1); }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move ${p.name} down`}
                  disabled={i === shown.length - 1}
                  onClick={(e) => { e.preventDefault(); step(p.id, 1); }}
                >
                  ↓
                </button>
              </span>
            )}
            <span className={`badge ${p.type}`}>{PROGRAM_TYPE_LABELS[p.type]}</span>
            <h3>{p.name}</h3>
            <div className="muted">{dateRange(p.start_date, p.end_date)}</div>
            {p.location && <div className="muted">{p.location}</div>}
            <div className="small">
              {p.e4e_lead ? `Lead: ${p.e4e_lead} · ` : ""}
              {p.registered_count} registered
              {p.type === "cohort" ? ` · ${p.session_count} sessions` : ""}
            </div>
            {p.grant && (
              <>
                <div className="small muted">Grant: {grantLabel(p.grant)}</div>
                <GrantStatusText grant={p.grant} className="small" />
              </>
            )}
          </a>
        ))}
      </div>
    </div>
  );
}
