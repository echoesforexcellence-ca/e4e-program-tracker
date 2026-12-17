export function formatDate(d: string | null | undefined): string {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function dateRange(start: string | null, end: string | null): string {
  if (!start && !end) return "Dates not set";
  if (!end || start === end) return formatDate(start ?? end);
  return `${formatDate(start)} – ${formatDate(end)}`;
}

export function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return "";
  return n.toLocaleString("en-CA", { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" });
}

/** Days from today until a YYYY-MM-DD date (negative if past). */
export function daysUntil(d: string | null | undefined): number | null {
  if (!d) return null;
  const [y, m, day] = d.split("-").map(Number);
  const target = new Date(y, m - 1, day).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}

/**
 * Where a grant stands. Once the final report is submitted or the grant is completed,
 * it no longer shows as due or overdue.
 */
export function grantStatus(g: {
  report_due: string | null;
  report_submitted: string | null;
  completed_on: string | null;
}): { text: string; tone: "done" | "urgent" | "normal" } | null {
  if (g.completed_on) return { text: `Grant completed ${formatDate(g.completed_on)}`, tone: "done" };
  if (g.report_submitted) return { text: `Final report submitted ${formatDate(g.report_submitted)}`, tone: "done" };
  const days = daysUntil(g.report_due);
  if (days === null) return null;
  if (days < 0) return { text: `Final report overdue (was due ${formatDate(g.report_due)})`, tone: "urgent" };
  if (days === 0) return { text: "Final report due today", tone: "urgent" };
  return {
    text: `Final report due ${formatDate(g.report_due)}${days <= 30 ? ` (in ${days} day${days === 1 ? "" : "s"})` : ""}`,
    tone: days <= 30 ? "urgent" : "normal",
  };
}
