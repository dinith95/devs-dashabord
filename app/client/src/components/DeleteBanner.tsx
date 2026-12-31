import type { DeleteResult } from "../../../src/types";

export interface DeleteOutcome {
  repoName: string;
  results: DeleteResult[];
}

// Result of the last branch deletion, shown above the filter until dismissed.
export function DeleteBanner({ outcome, onDismiss }: { outcome: DeleteOutcome | null; onDismiss: () => void }) {
  if (!outcome) return <div id="del-banner" className="banner" role="status" hidden />;
  const ok = outcome.results.filter((r) => r.deleted).length;
  const bad = outcome.results.length - ok;
  return (
    <div id="del-banner" className={"banner" + (bad ? " warn" : "")} role="status">
      <div className="grow">
        <h3>Deleted {ok} branch{ok === 1 ? "" : "es"} in {outcome.repoName}</h3>
        {bad > 0 && <p>{bad} could not be deleted.</p>}
        <ul>
          {outcome.results.map((r) => (
            <li key={r.name}>
              {r.deleted ? <span className="pill pill-merged">Deleted</span> : <span className="pill pill-unmerged">Skipped</span>}
              <span className="mono">{r.name}</span>
              {r.error && <span>{r.error}</span>}
            </li>
          ))}
        </ul>
      </div>
      <button type="button" className="x" aria-label="Dismiss message" onClick={onDismiss}>×</button>
    </div>
  );
}
