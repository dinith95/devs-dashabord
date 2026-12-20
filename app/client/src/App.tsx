import { useRef, useState, type KeyboardEvent } from "react";
import { readSession, writeSession } from "./utils/storage";
import { ClockPanel } from "./components/ClockPanel";
import { ReposPanel } from "./components/ReposPanel";
import { StatusBar, type StatusSummary } from "./components/StatusBar";
import { ClockIcon, DashboardIcon } from "./components/icons";

const TAB_KEY = "activeTab";
const TABS = [
  { id: "tab-repos", panel: "panel-repos", label: "Dashboard", Icon: DashboardIcon },
  { id: "tab-clock", panel: "panel-clock", label: "World clock", Icon: ClockIcon },
] as const;
type TabId = (typeof TABS)[number]["id"];

const NEXT_KEYS = ["ArrowDown", "ArrowRight"];
const PREV_KEYS = ["ArrowUp", "ArrowLeft"];

function initialTab(): TabId {
  const saved = readSession(TAB_KEY);
  return TABS.find((t) => t.id === saved)?.id ?? "tab-repos";
}

export function App() {
  const [active, setActive] = useState<TabId>(initialTab);
  const refs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const [summary, setSummary] = useState<StatusSummary>({ loadedAt: 0, error: null, total: 0, dirty: 0, behind: 0 });

  const select = (id: TabId, focus = false) => {
    setActive(id);
    writeSession(TAB_KEY, id);
    if (focus) {
      refs.current[id]?.focus();
    }
  };
  // Up/Down (and Left/Right) move between the activity bar items (roving tabindex).
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const step = NEXT_KEYS.includes(e.key) ? 1 : PREV_KEYS.includes(e.key) ? -1 : 0;
    if (step) {
      e.preventDefault();
      select(TABS[(i + step + TABS.length) % TABS.length].id, true);
    }
  };

  return (
    <div className="shell">
      <nav className="activity-bar" aria-label="Dashboard views">
        <div className="activity-items" role="tablist" aria-orientation="vertical">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => { refs.current[t.id] = el; }}
              type="button"
              className="activity"
              role="tab"
              id={t.id}
              title={t.label}
              aria-controls={t.panel}
              aria-selected={active === t.id}
              tabIndex={active === t.id ? 0 : -1}
              onClick={() => select(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              <t.Icon />
              <span className="activity-label">{t.label}</span>
            </button>
          ))}
        </div>
      </nav>
      <main>
        <h1 className="sr-only">DJ Dashboard</h1>
        <ReposPanel hidden={active !== "tab-repos"} onSummary={setSummary} />
        <ClockPanel hidden={active !== "tab-clock"} />
      </main>
      <StatusBar summary={summary} />
    </div>
  );
}
