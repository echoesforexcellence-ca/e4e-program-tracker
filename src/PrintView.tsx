import { dateRange } from "./format";
import { Summary } from "./Summary";
import { GrantSummary } from "./GrantSummary";
import type { attendanceStats } from "../shared/stats";
import { PROGRAM_TYPE_LABELS, displayName, type ProgramDetail } from "../shared/model";

/** Only visible when printing. */
export function PrintView({ detail, stats }: { detail: ProgramDetail; stats: ReturnType<typeof attendanceStats> }) {
  const { program } = detail;
  const registered = detail.participants.filter((p) => p.status === "registered");
  return (
    <div className="print-only">
      <img className="print-logo" src="/e4e-logo.png" alt="" />
      <h1>{program.name}</h1>
      <p>
        {PROGRAM_TYPE_LABELS[program.type]} · {dateRange(program.start_date, program.end_date)}
        {program.location ? ` · ${program.location}` : ""}
        {program.e4e_lead ? ` · E4E lead: ${program.e4e_lead}` : ""}
      </p>
      <GrantSummary grant={detail.grant} programId={program.id} />
      <h2>Registered participants ({registered.length})</h2>
      <p>{registered.map(displayName).join(", ") || "None"}</p>
      <Summary detail={detail} stats={stats} />
    </div>
  );
}
