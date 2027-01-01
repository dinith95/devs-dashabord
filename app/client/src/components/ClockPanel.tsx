import { useState } from "react";
import { useNow } from "../hooks/useNow";
import { readSession, writeSession } from "../utils/storage";
import { utcOffset, zoneName, ZONES, type Zone } from "../utils/time";
import { TimeConverter } from "./TimeConverter";

const HOUR12_KEY = "clock-hour12";

const timeFormat = (tz: string, hour12: boolean) =>
  new Intl.DateTimeFormat(hour12 ? "en-US" : "en-GB", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: hour12 ? "h12" : "h23",
  });

const CLOCK_FORMATS = new Map(ZONES.map((z) => [z.tz, {
  time24: timeFormat(z.tz, false),
  time12: timeFormat(z.tz, true),
  date: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  off: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, timeZoneName: "shortOffset" }),
  zone: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, timeZoneName: "short" }),
}]));

function Clock({ zone, now, hour12 }: { zone: Zone; now: Date; hour12: boolean }) {
  const f = CLOCK_FORMATS.get(zone.tz)!;
  const abbr = zoneName(f.zone, now);
  return (
    <div className="clock">
      <div className="clock-head"><span className="clock-label">{zone.label}</span><span className="clock-offset">{utcOffset(f.off, now)}</span></div>
      <div className="clock-time">{(hour12 ? f.time12 : f.time24).format(now)}</div>
      <div className="clock-date">{f.date.format(now) + (abbr && !abbr.startsWith("GMT+") ? " · " + abbr : "")}</div>
    </div>
  );
}

// Live clocks only re-render this small block every second, not the converter below.
function Clocks({ hour12 }: { hour12: boolean }) {
  const now = new Date(useNow(1000));
  return <div className="clocks">{ZONES.map((z) => <Clock key={z.tz} zone={z} now={now} hour12={hour12} />)}</div>;
}

function HourFormatSwitch({ hour12, onChange }: { hour12: boolean; onChange: (hour12: boolean) => void }) {
  return (
    <div className="clock-bar">
      <span className="hour-switch-label" aria-hidden="true">12-hour</span>
      <button
        type="button"
        role="switch"
        className="hour-switch"
        aria-checked={!hour12}
        aria-label="24-hour time"
        onClick={() => onChange(!hour12)}
      >
        <span className="hour-switch-thumb" />
      </button>
      <span className="hour-switch-label" aria-hidden="true">24-hour</span>
    </div>
  );
}

export function ClockPanel({ hidden }: { hidden: boolean }) {
  const [hour12, setHour12] = useState(() => readSession(HOUR12_KEY) === "1");
  const change = (value: boolean) => {
    setHour12(value);
    writeSession(HOUR12_KEY, value ? "1" : "0");
  };
  return (
    <section id="panel-clock" role="tabpanel" aria-labelledby="tab-clock" hidden={hidden}>
      <HourFormatSwitch hour12={hour12} onChange={change} />
      <Clocks hour12={hour12} />
      <TimeConverter hour12={hour12} />
    </section>
  );
}
