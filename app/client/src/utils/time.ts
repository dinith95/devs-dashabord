// Time helpers ported from the old public/app.js. All pure functions.

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "always" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];

// "3 hours ago", "just now", ...
export function ago(d: Date): string {
  const secs = Math.round((d.getTime() - Date.now()) / 1000);
  if (Math.abs(secs) < 60) return "just now";
  for (const [unit, size] of UNITS) {
    if (Math.abs(secs) >= size) return rtf.format(Math.trunc(secs / size), unit);
  }
  return "just now";
}

export interface Zone {
  tz: string;
  label: string;
}

// The zones shown on the World clock tab, both in the live clocks and in the converter.
export const ZONES: Zone[] = [
  { tz: "UTC", label: "UTC" },
  { tz: "Europe/London", label: "London" },
  { tz: "Asia/Colombo", label: "Sri Lanka" },
];

// "UTC+5:30" style label from a formatter created with timeZoneName: "shortOffset".
export function utcOffset(f: Intl.DateTimeFormat, d: Date): string {
  const off = f.formatToParts(d).find((p) => p.type === "timeZoneName")?.value || "GMT";
  return off === "GMT" ? "UTC+0" : off.replace("GMT", "UTC");
}

export function zoneName(f: Intl.DateTimeFormat, d: Date): string {
  return f.formatToParts(d).find((p) => p.type === "timeZoneName")?.value || "";
}

// Wall-clock of instant t in a zone, as a UTC ms value. `parts` must give year..second numerically.
export function wall(parts: Intl.DateTimeFormat, t: number): number {
  const q: Record<string, number> = {};
  parts.formatToParts(new Date(t)).forEach((p) => { q[p.type] = +p.value; });
  return Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second);
}

// Instant at which the zone shows hh:mm:ss on its date at `base` (two passes handle DST shifts).
export function instantFor(parts: Intl.DateTimeFormat, val: string, base: number): number {
  const [H, M, S] = val.split(":").map((n) => +n || 0);
  const w = new Date(wall(parts, base));
  const want = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), H, M, S);
  let t = want - (wall(parts, want) - want);
  t = want - (wall(parts, t) - t);
  return t;
}
