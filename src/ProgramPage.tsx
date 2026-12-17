import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { go } from "./router";
import { dateRange } from "./format";
import { ProgramForm } from "./ProgramForm";
import { Roster } from "./Roster";
import { SessionPanel } from "./SessionPanel";
import { Summary } from "./Summary";
import { PrintView } from "./PrintView";
import { GrantSummary } from "./GrantSummary";
import { attendanceStats } from "../shared/stats";
import { PROGRAM_TYPE_LABELS, isWorkshop, type ProgramDetail } from "../shared/model";

export function ProgramPage({ id, tab, sessionNumber }: { id: number; tab: string; sessionNumber: number }) {
  const [detail, setDetail] = useState<ProgramDetail | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getProgram(id).then(setDetail, (e) => setError(e.message));
  }, [id]);

  /** Runs an API call that returns the updated program, and shows errors. */
  const mutate = useCallback(async (fn: () => Promise<ProgramDetail>) => {
    setError("");
    try {
      setDetail(await fn());
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  }, []);

  const stats = useMemo(() => (detail ? attendanceStats(detail) : null), [detail]);

  if (!detail || !stats) {
    return (
      <div>
        <a href="#/">← All programs</a>
        {error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}
      </div>
    );
  }

  const { program } = detail;
  const workshop = isWorkshop(program.type);
  const session = detail.sessions.find((s) => s.number === sessionNumber) ?? detail.sessions[0];
  const base = `/program/${program.id}`;

  const doExport = async (kind: "xlsx" | "roster" | "attendance") => {
    setBusy(true);
    try {
      const ex = await import("./exporters");
      if (kind === "xlsx") await ex.exportProgramWorkbook(detail);
      if (kind === "roster") ex.exportRosterCsv(detail);
      if (kind === "attendance") ex.exportAttendanceCsv(detail);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete “${program.name}” and all of its participants, sessions and attendance? This can't be undone.`)) return;
    try {
      await api.deleteProgram(program.id);
      go("/");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div>
      <div className="no-print">
        <a href="#/">← All programs</a>
        <div className="page-head">
          <div>
            <span className={`badge ${program.type}`}>{PROGRAM_TYPE_LABELS[program.type]}</span>
            <h1>{program.name}</h1>
            <div className="muted">
              {dateRange(program.start_date, program.end_date)}
              {program.location ? ` · ${program.location}` : ""}
              {program.e4e_lead ? ` · E4E lead: ${program.e4e_lead}` : ""}
              {!workshop ? ` · ${program.session_count} sessions` : ""}
            </div>
            <GrantSummary grant={detail.grant} programId={program.id} />
            {program.notes && <p className="small">{program.notes}</p>}
          </div>
          <span className="spacer" />
          <button onClick={() => setEditing((v) => !v)}>Edit details</button>
          <button className="danger" onClick={remove}>Delete</button>
        </div>
        {editing && (
          <ProgramForm
            initial={program}
            saveLabel="Save changes"
            onCancel={() => setEditing(false)}
            onSave={async (values) => {
              await mutate(() => api.updateProgram(program.id, values));
              setEditing(false);
            }}
          />
        )}
        {error && <p className="error">{error}</p>}

        <div className="export-bar">
          <span className="muted small">Export:</span>
          <button disabled={busy} onClick={() => doExport("xlsx")}>Excel workbook</button>
          <button disabled={busy} onClick={() => doExport("roster")}>Roster CSV</button>
          <button disabled={busy} onClick={() => doExport("attendance")}>Attendance CSV</button>
          <button onClick={() => window.print()}>Print</button>
        </div>

        <nav className="tabs">
          <a className={tab === "roster" ? "active" : ""} href={`#${base}/roster`}>
            Participants ({detail.participants.filter((p) => p.status === "registered").length} registered)
          </a>
          <a className={tab === "sessions" ? "active" : ""} href={`#${base}/sessions/${session?.number ?? 1}`}>
            {workshop ? "Workshop day" : "Sessions"}
          </a>
          <a className={tab === "summary" ? "active" : ""} href={`#${base}/summary`}>Attendance summary</a>
        </nav>

        {tab === "roster" && <Roster detail={detail} stats={stats} mutate={mutate} />}
        {tab === "sessions" && session && (
          <>
            {!workshop && (
              <div className="session-picker">
                {detail.sessions.map((s) => (
                  <a
                    key={s.id}
                    className={s.number === session.number ? "chip active" : "chip"}
                    href={`#${base}/sessions/${s.number}`}
                  >
                    Session {s.number}
                  </a>
                ))}
              </div>
            )}
            <SessionPanel key={session.id} detail={detail} session={session} stats={stats} mutate={mutate} />
          </>
        )}
        {tab === "summary" && <Summary detail={detail} stats={stats} />}
      </div>
      <PrintView detail={detail} stats={stats} />
    </div>
  );
}
