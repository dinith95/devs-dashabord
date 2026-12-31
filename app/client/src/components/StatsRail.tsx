import { useState } from "react";
import type { RepoStatus, SyncResponse, SyncResult } from "../../../src/types";
import { errorMessage, syncDefaultBranches } from "../api";
import { POLL_MS } from "../hooks/useStatus";
import { useNow } from "../hooks/useNow";
import { ago } from "../utils/time";
import { RefreshIcon, SyncIcon } from "./icons";

// "Updated Ns ago / Refreshes in Ns". Ticks on its own so the cards don't re-render every second.
function RefreshText({ loadedAt, error }: { loadedAt: number; error: string | null }) {
  const now = useNow(1000);
  if (!loadedAt) {
    return <div className="rail-line">Loading…</div>;
  }
  const age = Math.max(0, Math.floor((now - loadedAt) / 1000));
  return (
    <>
      <div className={error ? "rail-line rail-bad" : "rail-line"} title={error ? `Last refresh failed: ${error}` : undefined}>
        <span className="pulse" aria-hidden="true" />
        {error ? "Refresh failed" : "Updated"} {age < 5 ? "just now" : `${age}s ago`}
      </div>
      <div>Refreshes in {Math.max(0, POLL_MS / 1000 - age)}s</div>
    </>
  );
}

function SyncedText({ syncedAt }: { syncedAt?: string }) {
  useNow(15000); // keeps "N minutes ago" current
  return <div className="rail-line">{syncedAt ? `Synced ${ago(new Date(syncedAt))}` : "Not synced yet"}</div>;
}

// "1 updated, 4 up to date", then a line per repo whose branch could not be synced.
function SyncSummary({ results }: { results: SyncResult[] }) {
  const count = (outcome: SyncResult["outcome"]) => results.filter((r) => r.outcome === outcome).length;
  const parts = [[count("updated"), "updated"], [count("current"), "up to date"], [count("skipped"), "skipped"], [count("failed"), "failed"]] as const;
  const problems = results.filter((r) => r.outcome === "skipped" || r.outcome === "failed");
  return (
    <>
      <div>{parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`).join(", ") || "No repos to sync"}</div>
      {problems.length > 0 && (
        <ul className="sync-problems">
          {problems.map((r, i) => (
            <li key={i} className={r.outcome === "failed" ? "rail-bad" : undefined} title={`${r.name} (${r.branch}): ${r.detail}`}>{r.name}: {r.detail}</li>
          ))}
        </ul>
      )}
    </>
  );
}

interface Props {
  repos: RepoStatus[];
  loadedAt: number;
  error: string | null; // only set when earlier data is still shown
  sync?: SyncResponse;
  onRefresh: () => Promise<void>;
}

// Stats, manual refresh and default-branch sync. A column on the right of the window; a row above the cards when narrow.
// Design: design/repos-panel-stats-rail/.
export function StatsRail({ repos, loadedAt, error, sync, onRefresh }: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };
  // The reload brings the new ahead/behind counts and the sync results.
  const runSync = async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      await syncDefaultBranches();
      await onRefresh();
    } catch (err) {
      setSyncError(errorMessage(err));
    } finally {
      setSyncing(false);
    }
  };

  const stat = (n: number, label: string, cls = "") => (
    <div className="stat"><div className={`num ${cls}`}>{n}</div><div>{label}</div></div>
  );
  return (
    <aside className="rail" aria-label="Repo stats">
      <div className="stats">
        {stat(repos.length, "repos tracked")}
        {stat(repos.filter((r) => r.uncommitted).length, "with uncommitted changes", "num-dirty")}
        {stat(repos.filter((r) => r.behind).length, "behind their default branch", "num-behind")}
      </div>
      <div className="rail-group">
        <RefreshText loadedAt={loadedAt} error={error} />
        <button type="button" className="rail-btn rail-btn-main" disabled={refreshing} onClick={refresh}>
          <RefreshIcon spinning={refreshing} />{refreshing ? "Refreshing…" : "Refresh now"}
        </button>
      </div>
      <div className="rail-group">
        <SyncedText syncedAt={sync?.syncedAt} />
        <div role="status">
          {syncError !== null ? <div className="rail-bad">Sync failed: {syncError}</div> : sync ? <SyncSummary results={sync.results} /> : "Default branches, from origin"}
        </div>
        <button type="button" className="rail-btn" disabled={syncing} title="Fetch each default branch from origin and fast-forward the local copy" onClick={runSync}>
          <SyncIcon />{syncing ? "Syncing…" : "Sync default branches"}
        </button>
      </div>
    </aside>
  );
}
