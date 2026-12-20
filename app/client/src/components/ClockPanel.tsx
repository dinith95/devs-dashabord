import { useNow } from "../hooks/useNow";
import { utcOffset, zoneName, ZONES, type Zone } from "../utils/time";
import { TimeConverter } from "./TimeConverter";

const CLOCK_FORMATS = new Map(ZONES.map((z) => [z.tz, {
  time: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }),
  date: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  off: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, timeZoneName: "shortOffset" }),
  zone: new Intl.DateTimeFormat("en-GB", { timeZone: z.tz, timeZoneName: "short" }),
}]));

function Clock({ zone, now }: { zone: Zone; now: Date }) {
  const f = CLOCK_FORMATS.get(zone.tz)!;
  const abbr = zoneName(f.zone, now);
  return (
    <div className="clock">
      <div className="clock-head"><span className="clock-label">{zone.label}</span><span className="clock-offset">{utcOffset(f.off, now)}</span></div>
      <div className="clock-time">{f.time.format(now)}</div>
      <div className="clock-date">{f.date.format(now) + (abbr && !abbr.startsWith("GMT+") ? " · " + abbr : "")}</div>
    </div>
  );
}

// Live clocks only re-render this small block every second, not the converter below.
function Clocks() {
  const now = new Date(useNow(1000));
  return <div className="clocks">{ZONES.map((z) => <Clock key={z.tz} zone={z} now={now} />)}</div>;
}

export function ClockPanel({ hidden }: { hidden: boolean }) {
  return (
    <section id="panel-clock" role="tabpanel" aria-labelledby="tab-clock" hidden={hidden}>
      <Clocks />
      <TimeConverter />
    </section>
  );
}
