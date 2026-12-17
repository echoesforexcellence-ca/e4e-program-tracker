import { formatDate, formatMoney, grantStatus } from "./format";
import { grantLabel, type Grant } from "../shared/model";

export function GrantStatusText({ grant, className = "" }: { grant: Grant; className?: string }) {
  const st = grantStatus(grant);
  return st ? <span className={`due ${st.tone} ${className}`}>{st.text}</span> : null;
}

export function GrantSummary({ grant, programId }: { grant: Grant | null; programId: number }) {
  if (!grant) return null;
  const outstanding =
    grant.amount !== null && grant.received !== null ? Math.max(0, grant.amount - grant.received) : null;
  const others = grant.programs.filter((p) => p.id !== programId);
  return (
    <div className="grant-summary">
      <strong>Grant: {grantLabel(grant)}</strong>
      {grant.amount !== null && <span>{formatMoney(grant.amount)} total</span>}
      {grant.received !== null && <span>{formatMoney(grant.received)} received</span>}
      {outstanding !== null && outstanding > 0 && <span>{formatMoney(outstanding)} still to come</span>}
      {grant.end_date && <span>Ends {formatDate(grant.end_date)}</span>}
      <GrantStatusText grant={grant} />
      {others.length > 0 && (
        <span>
          Shared with{" "}
          {others.map((o, i) => (
            <span key={o.id}>
              {i > 0 && ", "}
              <a href={`#/program/${o.id}`}>{o.name}</a>
            </span>
          ))}
        </span>
      )}
      <a href="#/grants" className="no-print">Edit grant</a>
    </div>
  );
}
