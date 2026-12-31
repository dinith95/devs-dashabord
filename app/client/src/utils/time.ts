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

// Parses a typed time into "HH:MM:SS" (24-hour), or null if it isn't a full time.
// Accepts "15:04", "15:04:05" and, with AM/PM, "3:04 pm" or "03:04:05 PM" (hour 1-12).
export function parseTime(text: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([ap])\.?\s*m\.?)?\s*$/i.exec(text);
  if (!m) {
    return null;
  }
  let h = +m[1];
  const min = +m[2];
  const sec = m[3] ? +m[3] : 0;
  if (min > 59 || sec > 59) {
    return null;
  }
  if (m[4]) {
    if (h < 1 || h > 12) {
      return null;
    }
    h = (h % 12) + (m[4].toLowerCase() === "p" ? 12 : 0);
  } else if (h > 23) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(min)}:${pad(sec)}`;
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
