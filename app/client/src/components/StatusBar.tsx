import { POLL_MS } from "../hooks/useStatus";
import { useNow } from "../hooks/useNow";

// What the Repos panel last loaded, for the status bar.
export interface StatusSummary {
  loadedAt: number;
  error: string | null; // only set when earlier data is still shown
  total: number;
  dirty: number;
  behind: number;
}

// "Updated Ns ago · refreshes in Ns". Ticks on its own so the cards don't re-render every second.
export function RefreshText({ loadedAt, error }: { loadedAt: number; error: string | null }) {
  const now = useNow(1000);
  let text: string;
  if (!loadedAt) {
    text = "Loading…";
  } else {
    const age = Math.max(0, Math.floor((now - loadedAt) / 1000));
    text = `Updated ${age < 5 ? "just now" : age + "s ago"} · refreshes in ${Math.max(0, POLL_MS / 1000 - age)}s`;
  }
  return (
    <span title={error ? `Last refresh failed: ${error}` : undefined}>{error ? `Refresh failed · ${text}` : text}</span>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// VS Code style status bar along the bottom of the window (desktop only; design: the side menu canvas).
export function StatusBar({ summary }: { summary: StatusSummary }) {
  const { loadedAt, error, total, dirty, behind } = summary;
  return (
    <footer className={error ? "status-bar status-bar-error" : "status-bar"}>
      <span className="sb-item"><span className="sb-pulse" aria-hidden="true" /><RefreshText loadedAt={loadedAt} error={error} /></span>
      {loadedAt > 0 && (
        <>
          <span className="sb-item">{plural(total, "repo")}</span>
          <span className="sb-item">{dirty} with uncommitted changes</span>
          <span className="sb-item sb-right">{behind} behind their default branch</span>
        </>
      )}
    </footer>
  );
}
