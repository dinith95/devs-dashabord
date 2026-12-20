import { useEffect, useRef, useState } from "react";
import type { DeleteResult, RepoStatus } from "../../../src/types";
import { useStatus } from "../hooks/useStatus";
import { readSession, writeSession } from "../utils/storage";
import { CommitDialog } from "./CommitDialog";
import { DeleteBanner, type DeleteOutcome } from "./DeleteBanner";
import { DeleteDialog } from "./DeleteDialog";
import { RepoCard } from "./RepoCard";
import { RefreshText, type StatusSummary } from "./StatusBar";
import { CloseIcon, SearchIcon } from "./icons";

const FILTER_KEY = "repoFilter";

// The refresh line above the tiles; on desktop the status bar shows it instead (CSS hides .top).
function RefreshLine({ loadedAt, error }: { loadedAt: number; error: string | null }) {
  return (
    <p className="refresh" id="refresh">
      <span className="pulse" aria-hidden="true" />
      <RefreshText loadedAt={loadedAt} error={error} />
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

export function ReposPanel({ hidden, onSummary }: { hidden: boolean; onSummary: (s: StatusSummary) => void }) {
  const [deleting, setDeleting] = useState<RepoStatus | null>(null);
  const [committing, setCommitting] = useState<RepoStatus | null>(null);
  const { repos, error, loadedAt, refresh } = useStatus(deleting !== null || committing !== null); // no polling under a dialog

  // Feed the status bar after each load.
  useEffect(() => {
    const list = repos ?? [];
    onSummary({
      loadedAt,
      error: repos !== null ? error : null,
      total: list.length,
      dirty: list.filter((r) => r.uncommitted).length,
      behind: list.filter((r) => r.behind).length,
    });
  }, [repos, error, loadedAt, onSummary]);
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
    body = <p className="empty cards-msg">{error ? `Could not load repos: ${error}` : "Loading…"}</p>;
  } else if (!all.length) {
    body = <p className="empty cards-msg">No repos configured. Add paths to repos.json.</p>;
  } else {
    body = shown.map((r) => (
      <RepoCard key={r.path} repo={r} expanded={expanded.has(r.path)} onToggle={() => toggle(r.path)} onDelete={() => setDeleting(r)} onCommit={() => setCommitting(r)} />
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
      <div className="cards">{body}</div>
      <p id="no-match" className="empty" hidden={!(q && all.length && !shown.length)}>No repos match that name.</p>
      {committing && <CommitDialog key={committing.path} repo={committing} onClose={() => { setCommitting(null); void refresh(); }} onChanged={() => void refresh()} />}
      {deleting && <DeleteDialog key={deleting.path} repo={deleting} onClose={() => setDeleting(null)} onDeleted={onDeleted} />}
    </section>
  );
}
