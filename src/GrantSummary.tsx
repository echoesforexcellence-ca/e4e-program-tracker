import { formatDate, formatMoney, reportDueLabel } from "./format";
import type { Program } from "../shared/model";

export function hasGrant(p: Program) {
  return Boolean(p.grant_provider || p.grant_amount !== null || p.grant_received !== null || p.grant_end_date || p.grant_report_due);
}

export function GrantSummary({ program: p }: { program: Program }) {
  if (!hasGrant(p)) return null;
  const outstanding =
    p.grant_amount !== null && p.grant_received !== null ? Math.max(0, p.grant_amount - p.grant_received) : null;
  const due = reportDueLabel(p.grant_report_due);
  return (
    <div className="grant-summary">
      <strong>Grant{p.grant_provider ? `: ${p.grant_provider}` : ""}</strong>
      {p.grant_amount !== null && <span>{formatMoney(p.grant_amount)} awarded</span>}
      {p.grant_received !== null && <span>{formatMoney(p.grant_received)} received</span>}
      {outstanding !== null && outstanding > 0 && <span>{formatMoney(outstanding)} still to come</span>}
      {p.grant_end_date && <span>Ends {formatDate(p.grant_end_date)}</span>}
      {due && <span className={due.urgent ? "due urgent" : "due"}>{due.text}</span>}
    </div>
  );
}
