import { useRef, useState, type KeyboardEvent } from "react";
import { readSession, writeSession } from "./utils/storage";
import { ClockPanel } from "./components/ClockPanel";
import { ReposPanel } from "./components/ReposPanel";

const TAB_KEY = "activeTab";
const TABS = [
  { id: "tab-repos", panel: "panel-repos", label: "Repos" },
  { id: "tab-clock", panel: "panel-clock", label: "World clock" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function initialTab(): TabId {
  const saved = readSession(TAB_KEY);
  return TABS.find((t) => t.id === saved)?.id ?? "tab-repos";
}

export function App() {
  const [active, setActive] = useState<TabId>(initialTab);
  const refs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const select = (id: TabId, focus = false) => {
    setActive(id);
    writeSession(TAB_KEY, id);
    if (focus) refs.current[id]?.focus();
  };
  // Left/Right arrows move between tabs (roving tabindex).
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step) select(TABS[(i + step + TABS.length) % TABS.length].id, true);
  };

  return (
    <main>
      <header className="top">
        <div>
          <h1>DJ Dashboard</h1>
        </div>
      </header>
      <div className="tabs" role="tablist" aria-label="Dashboard views">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => { refs.current[t.id] = el; }}
            type="button"
            className="tab"
            role="tab"
            id={t.id}
            aria-controls={t.panel}
            aria-selected={active === t.id}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => select(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ReposPanel hidden={active !== "tab-repos"} />
      <ClockPanel hidden={active !== "tab-clock"} />
    </main>
  );
}
