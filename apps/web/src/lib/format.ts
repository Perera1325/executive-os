export const TZ = "Asia/Colombo";

export function money(n: number | null | undefined, currency = "LKR", digits = 2): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-LK", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function compact(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function pct(n: number | null | undefined, digits = 1): string {
  return n === null || n === undefined ? "—" : `${n.toFixed(digits)}%`;
}

export function fmtDate(v: string | null | undefined): string {
  if (!v) return "—";
  const d = v.length === 10 ? new Date(`${v}T00:00:00+05:30`) : new Date(v);
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function fmtDateTime(v: string | null | undefined): string {
  if (!v) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(v));
}

export function fmtTime(v: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(v));
}

/** ISO instant -> value for <input type="datetime-local"> expressed in Sri Lanka time. */
export function toColomboInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** <input type="datetime-local"> value (Sri Lanka time) -> ISO string with explicit +05:30 offset. */
export function fromColomboInput(v: string): string {
  return v ? `${v}:00+05:30` : "";
}

export function daysUntil(date: string): number {
  const d = new Date(`${date}T00:00:00+05:30`).getTime();
  return Math.round((d - Date.now()) / 86_400_000);
}

export function titleCase(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
