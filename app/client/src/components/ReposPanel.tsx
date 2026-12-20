import { useRef, useState } from "react";
import type { DeleteResult, RepoStatus } from "../../../src/types";
import { POLL_MS, useStatus } from "../hooks/useStatus";
import { useNow } from "../hooks/useNow";
import { readSession, writeSession } from "../utils/storage";
import { CommitDialog } from "./CommitDialog";
import { DeleteBanner, type DeleteOutcome } from "./DeleteBanner";
import { DeleteDialog } from "./DeleteDialog";
import { RepoRow } from "./RepoRow";
import { CloseIcon, SearchIcon } from "./icons";

const FILTER_KEY = "repoFilter";

// "Updated Ns ago · refreshes in Ns". Ticks on its own so the table doesn't re-render every second.
function RefreshLine({ loadedAt, error }: { loadedAt: number; error: string | null }) {
  const now = useNow(1000);
  let text: string;
  if (!loadedAt) text = "Loading…";
  else {
    const age = Math.max(0, Math.floor((now - loadedAt) / 1000));
    text = `Updated ${age < 5 ? "just now" : age + "s ago"} · refreshes in ${Math.max(0, POLL_MS / 1000 - age)}s`;
  }
  return (
    <p className="refresh">
      <span className="pulse" aria-hidden="true" />
      <span id="refresh" title={error ? `Last refresh failed: ${error}` : undefined}>{error ? `Refresh failed · ${text}` : text}</span>
    </p>
  );
}

function Tiles({ repos }: { repos: RepoStatus[] }) {
  const tile = (n: number, label: string, cls = "") => (
    <div className="tile"><div className={`num ${cls}`}>{n}</div><div>{label}</div></div>
  );
  return (
    <div className="tiles">
      {tile(repos.length, "repos tracked")}
      {tile(repos.filter((r) => r.uncommitted).length, "with uncommitted changes", "num-dirty")}
      {tile(repos.filter((r) => r.behind).length, "behind their default branch", "num-behind")}
    </div>
  );
}

export function ReposPanel({ hidden }: { hidden: boolean }) {
  const [deleting, setDeleting] = useState<RepoStatus | null>(null);
  const [committing, setCommitting] = useState<RepoStatus | null>(null);
  const { repos, error, loadedAt, refresh } = useStatus(deleting !== null || committing !== null); // no polling under a dialog
  const [filter, setFilter] = useState(() => readSession(FILTER_KEY) ?? "");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [outcome, setOutcome] = useState<DeleteOutcome | null>(null);
  const filterRef = useRef<HTMLInputElement>(null);

  const changeFilter = (value: string) => {
    setFilter(value);
    writeSession(FILTER_KEY, value);
  };
  const toggle = (repoPath: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(repoPath)) next.delete(repoPath); else next.add(repoPath);
      return next;
    });
  const onDeleted = (results: DeleteResult[]) => {
    if (deleting) setOutcome({ repoName: deleting.name, results });
    setDeleting(null);
    void refresh();
  };

  const all = repos ?? [];
  const q = filter.trim().toLowerCase();
  const shown = q ? all.filter((r) => r.name.toLowerCase().includes(q)) : all;
  const count = !all.length ? "" : q ? `${shown.length} of ${all.length} repos` : `${all.length} repos`;

  let body;
  if (repos === null) {
    body = <tr><td colSpan={6} className="empty">{error ? `Could not load repos: ${error}` : "Loading…"}</td></tr>;
  } else if (!all.length) {
    body = <tr><td colSpan={6} className="empty">No repos configured. Add paths to repos.json.</td></tr>;
  } else {
    body = shown.map((r) => (
      <RepoRow key={r.path} repo={r} expanded={expanded.has(r.path)} onToggle={() => toggle(r.path)} onDelete={() => setDeleting(r)} onCommit={() => setCommitting(r)} />
    ));
  }

  return (
    <section id="panel-repos" role="tabpanel" aria-labelledby="tab-repos" hidden={hidden}>
      <div className="top">
        <p className="sub">{all.length} repo(s) tracked</p>
        <RefreshLine loadedAt={loadedAt} error={repos !== null ? error : null} />
      </div>
      <DeleteBanner outcome={outcome} onDismiss={() => setOutcome(null)} />
      <Tiles repos={all} />
      <div className="filter">
        <div className="search">
          <SearchIcon />
          <label htmlFor="repo-filter" className="sr-only">Filter by repo name</label>
          <input
            ref={filterRef}
            id="repo-filter"
            type="search"
            placeholder="Filter by repo name"
            autoComplete="off"
            value={filter}
            onChange={(e) => changeFilter(e.target.value)}
          />
          <button type="button" id="filter-clear" aria-label="Clear filter" hidden={!q} onClick={() => { changeFilter(""); filterRef.current?.focus(); }}>
            <CloseIcon />
          </button>
        </div>
        <span className="filter-count" aria-live="polite">{count}</span>
      </div>
      <div className="wrap">
        <table>
          <thead><tr><th>Repo</th><th>Active branch</th><th>Uncommitted</th><th>Pull request</th><th>vs default</th><th>Branches</th></tr></thead>
          <tbody>{body}</tbody>
        </table>
      </div>
      <p id="no-match" className="empty" hidden={!(q && all.length && !shown.length)}>No repos match that name.</p>
      {committing && <CommitDialog key={committing.path} repo={committing} onClose={() => { setCommitting(null); void refresh(); }} onChanged={() => void refresh()} />}
      {deleting && <DeleteDialog key={deleting.path} repo={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />}
    </section>
  );
}
