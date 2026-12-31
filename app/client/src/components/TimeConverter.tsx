import { useState } from "react";
import { instantFor, parseTime, utcOffset, ZONES } from "../utils/time";
import { ChevronIcon } from "./icons";

const fmt = (tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", ...o });
const FIELDS = ZONES.map((z) => ({
  ...z,
  time24: fmt(z.tz, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  time12: new Intl.DateTimeFormat("en-US", { timeZone: z.tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h12" }),
  date: fmt(z.tz, { weekday: "short", day: "numeric", month: "short" }),
  off: fmt(z.tz, { timeZoneName: "shortOffset" }),
  parts: fmt(z.tz, { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }),
}));

interface Conv {
  open: boolean;
  ms: number | null; // the instant being shown; set to "now" when opened or reset, then stays still
  src: string | null; // zone the user last typed in
}

// Typing a time in one zone fills the others. Independent of the live clocks: it does not tick.
// `hour12` comes from the 12-hour / 24-hour switch above the clocks. The fields are text inputs because a
// native <input type="time"> always follows the browser's locale, whatever the page asks for.
export function TimeConverter({ hour12 }: { hour12: boolean }) {
  const [conv, setConv] = useState<Conv>({ open: false, ms: null, src: null });
  // The field being typed in keeps the user's own text, so a half-entered time isn't overwritten.
  const [editing, setEditing] = useState<{ tz: string; value: string } | null>(null);

  const has = conv.ms != null;
  const d = new Date(conv.ms ?? Date.now());
  const src = has ? FIELDS.find((f) => f.tz === conv.src) : undefined;

  const onInput = (f: (typeof FIELDS)[number], value: string) => {
    setEditing({ tz: f.tz, value });
    const time = parseTime(value);
    if (!time) {
      return; // incomplete or invalid entry: wait for a full time
    }
    setConv((c) => ({ ...c, ms: instantFor(f.parts, time, c.ms ?? Date.now()), src: f.tz }));
  };

  return (
    <div className="converter">
      <button
        type="button"
        className="conv-toggle"
        aria-expanded={conv.open}
        aria-controls="conv-body"
        onClick={() => { setEditing(null); setConv((c) => ({ open: !c.open, ms: c.open ? null : Date.now(), src: null })); }}
      >
        <span>Time converter</span>
        <ChevronIcon />
      </button>
      <div className="conv-body" id="conv-body" hidden={!conv.open}>
        <div className="conv-top">
          <p className="conv-hint">
            {src
              ? `Converting from ${src.label}. Change any field and the others follow.`
              : "Showing the time when you opened this. Type a time in any field and the others adjust. It does not tick."}
          </p>
          <button type="button" className="conv-clear" onClick={() => { setEditing(null); setConv((c) => ({ ...c, ms: Date.now(), src: null })); }}>
            Reset to now
          </button>
        </div>
        <div className="conv-grid">
          {FIELDS.map((f, i) => {
            const typed = editing?.tz === f.tz ? editing.value : null;
            return (
              <div key={f.tz} className="conv-field">
                <label htmlFor={`conv-${i}`}><span className="conv-name">{f.label}</span> <span className="conv-offset">{utcOffset(f.off, d)}</span></label>
                <input
                  id={`conv-${i}`}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={hour12 ? "hh:mm:ss AM" : "hh:mm:ss"}
                  aria-invalid={typed != null && typed.trim() !== "" && !parseTime(typed)}
                  className={has && conv.src === f.tz ? "source" : undefined}
                  value={typed ?? (has ? (hour12 ? f.time12 : f.time24).format(d) : "")}
                  onChange={(e) => onInput(f, e.target.value)}
                  onBlur={() => setEditing(null)}
                />
                <span className="conv-date">{has ? f.date.format(d) : "Enter a time to convert"}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
