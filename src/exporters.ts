import ExcelJS from "exceljs";
import { attendanceRate, attendanceStats } from "../shared/stats";
import {
  ATTENDANCE_LABELS,
  PARTICIPANT_STATUS_LABELS,
  PROGRAM_TYPE_LABELS,
  ROLES,
  displayName,
  grantLabel,
  type Grant,
  type ProgramDetail,
} from "../shared/model";

function grantRow(g: Grant) {
  return {
    Grant: g.name,
    Provider: g.provider,
    "Total amount": g.amount ?? "",
    "Funds received": g.received ?? "",
    Outstanding: g.amount !== null && g.received !== null ? Math.max(0, g.amount - g.received) : "",
    "Grant end date": g.end_date ?? "",
    "Final report due": g.report_due ?? "",
    "Final report submitted": g.report_submitted ?? "",
    "Grant completed": g.completed_on ?? "",
    Programs: g.programs.map((p) => p.name).join(", "),
    Notes: g.notes,
  };
}

// ---------- shared row builders ----------

function programRow(d: ProgramDetail) {
  const p = d.program;
  return {
    Program: p.name,
    Type: PROGRAM_TYPE_LABELS[p.type],
    Location: p.location,
    "Start date": p.start_date ?? "",
    "End date": p.end_date ?? "",
    "E4E lead": p.e4e_lead,
    Sessions: p.session_count,
    Registered: d.participants.filter((x) => x.status === "registered").length,
    Grant: d.grant ? grantLabel(d.grant) : "",
    "Grant shared with": d.grant ? d.grant.programs.filter((x) => x.id !== p.id).map((x) => x.name).join(", ") : "",
    Notes: p.notes,
  };
}

function participantRows(d: ProgramDetail) {
  const stats = attendanceStats(d);
  return d.participants.map((p) => {
    const c = stats.participant(p.id);
    return {
      Program: d.program.name,
      "First name": p.first_name,
      "Last initial": p.last_initial,
      Status: PARTICIPANT_STATUS_LABELS[p.status],
      "Registered on": p.registered_on ?? "",
      "Participant email": p.participant_email,
      "Parent email": p.parent_email,
      Present: c.present,
      Absent: c.absent,
      Excused: c.excused,
      "Attendance rate": attendanceRate(c),
      "Sessions missed": d.sessions
        .filter((s) => ["absent", "excused"].includes(stats.get(s.id, p.id)?.status ?? ""))
        .map((s) => (d.program.type === "cohort" ? s.number : "Workshop"))
        .join(", "),
    };
  });
}

function sessionRows(d: ProgramDetail) {
  const stats = attendanceStats(d);
  const nameOf = (id: number | null | undefined) => {
    const p = d.participants.find((x) => x.id === id);
    return p ? displayName(p) : "";
  };
  const cohort = d.program.type === "cohort";
  return d.sessions.map((s) => {
    const c = stats.session(s.id);
    const row: Record<string, string | number> = {
      Program: d.program.name,
      Session: cohort ? s.number : "Workshop",
      Date: s.session_date ?? "",
      Facilitators: s.facilitators.join(", "),
      "Youth mentors": s.youth_mentors.join(", "),
      "Guest speaker": s.guest_speaker_name,
      "Guest speaker topic": s.guest_speaker_topic,
    };
    for (const r of ROLES) row[r.label] = cohort ? nameOf(s.roles[r.key]) : "";
    row.Present = c.present;
    row.Absent = c.absent;
    row.Excused = c.excused;
    row.Notes = s.notes;
    return row;
  });
}

function attendanceRows(d: ProgramDetail) {
  const stats = attendanceStats(d);
  const rows: Record<string, string | number>[] = [];
  for (const s of d.sessions) {
    for (const p of d.participants) {
      const a = stats.get(s.id, p.id);
      if (!a && p.status !== "registered") continue;
      rows.push({
        Program: d.program.name,
        Session: d.program.type === "cohort" ? s.number : "Workshop",
        Date: s.session_date ?? "",
        Participant: displayName(p),
        Attendance: a ? ATTENDANCE_LABELS[a.status] : "Not marked",
        "Please specify": a?.note ?? "",
      });
    }
  }
  return rows;
}

/** Wide grid: one row per participant, one column per session. */
function attendanceGrid(d: ProgramDetail) {
  const stats = attendanceStats(d);
  const cohort = d.program.type === "cohort";
  return d.participants
    .filter((p) => p.status === "registered" || d.sessions.some((s) => stats.get(s.id, p.id)))
    .map((p) => {
      const row: Record<string, string> = { Participant: displayName(p) };
      for (const s of d.sessions) {
        const a = stats.get(s.id, p.id);
        row[cohort ? `Session ${s.number}` : "Workshop"] = a
          ? ATTENDANCE_LABELS[a.status] + (a.note ? ` (${a.note})` : "")
          : "";
      }
      if (cohort) row["Attendance rate"] = attendanceRate(stats.participant(p.id));
      return row;
    });
}

// ---------- Excel ----------

function addSheet(wb: ExcelJS.Workbook, name: string, rows: Record<string, unknown>[], dropProgram = false) {
  const ws = wb.addWorksheet(name);
  const data = dropProgram ? rows.map(({ Program: _p, ...rest }) => rest) : rows;
  if (data.length === 0) {
    ws.addRow(["No data yet"]);
    return;
  }
  const headers = Object.keys(data[0]);
  ws.columns = headers.map((h) => ({
    header: h,
    key: h,
    width: Math.min(40, Math.max(h.length + 2, ...data.map((r) => String(r[h] ?? "").length + 2))),
  }));
  data.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

async function downloadWorkbook(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}

export async function exportProgramWorkbook(d: ProgramDetail) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "E4E Program Tracker";
  const info = wb.addWorksheet("Program");
  Object.entries(programRow(d)).forEach(([k, v]) => info.addRow([k, v]));
  info.getColumn(1).font = { bold: true };
  info.getColumn(1).width = 16;
  info.getColumn(2).width = 40;
  if (d.grant) {
    const gs = wb.addWorksheet("Grant");
    Object.entries(grantRow(d.grant)).forEach(([k, v]) => gs.addRow([k, v]));
    gs.getColumn(1).font = { bold: true };
    gs.getColumn(1).width = 22;
    gs.getColumn(2).width = 40;
  }
  addSheet(wb, "Participants", participantRows(d), true);
  addSheet(wb, d.program.type === "cohort" ? "Sessions" : "Workshop day", sessionRows(d), true);
  addSheet(wb, "Attendance grid", attendanceGrid(d));
  addSheet(wb, "Attendance list", attendanceRows(d), true);
  await downloadWorkbook(wb, `${slug(d.program.name)}.xlsx`);
}

export async function exportAllPrograms(all: ProgramDetail[], grants: Grant[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "E4E Program Tracker";
  addSheet(wb, "Programs", all.map(programRow));
  addSheet(wb, "Grants", grants.map(grantRow));
  addSheet(wb, "Participants", all.flatMap(participantRows));
  addSheet(wb, "Sessions", all.flatMap(sessionRows));
  addSheet(wb, "Attendance", all.flatMap(attendanceRows));
  await downloadWorkbook(wb, `e4e-programs-${new Date().toLocaleDateString("en-CA")}.xlsx`);
}

// ---------- CSV ----------

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\r\n");
}

function downloadCsv(rows: Record<string, unknown>[], filename: string) {
  download(new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" }), filename);
}

export function exportRosterCsv(d: ProgramDetail) {
  downloadCsv(participantRows(d), `${slug(d.program.name)}-roster.csv`);
}

export function exportAttendanceCsv(d: ProgramDetail) {
  downloadCsv(attendanceRows(d), `${slug(d.program.name)}-attendance.csv`);
}

// ---------- helpers ----------

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "program";
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
