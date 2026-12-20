import { ago } from "../utils/time";

// Relative time ("3 hours ago") with the exact local time on hover.
export function RelTime({ iso }: { iso: string | undefined }) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return <time dateTime={iso}>{iso}</time>;
  return <time dateTime={iso} title={d.toLocaleString()}>{ago(d)}</time>;
}
