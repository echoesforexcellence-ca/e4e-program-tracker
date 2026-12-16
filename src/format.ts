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

/** "Final report due Jul 31, 2027", with urgency when close or overdue. */
export function reportDueLabel(d: string | null | undefined): { text: string; urgent: boolean } | null {
  const days = daysUntil(d);
  if (days === null) return null;
  if (days < 0) return { text: `Final report overdue (was due ${formatDate(d)})`, urgent: true };
  if (days === 0) return { text: "Final report due today", urgent: true };
  return { text: `Final report due ${formatDate(d)}${days <= 30 ? ` (in ${days} day${days === 1 ? "" : "s"})` : ""}`, urgent: days <= 30 };
}
