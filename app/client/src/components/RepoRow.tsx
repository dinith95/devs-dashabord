import type { RepoStatus } from "../../../src/types";
import { deletableBranches, isProtected, jiraKey } from "../utils/branches";
import { OpenButton } from "./OpenButton";
import { PrCell } from "./PrCell";
import { RelTime } from "./RelTime";
import { TicketIcon, TrashIcon } from "./icons";

// "↑ ahead ↓ behind" pill; a dash when the default branch doesn't exist.
function VsPill({ ahead, behind, base }: { ahead?: number; behind?: number; base?: string }) {
  if (ahead === undefined) return <span className="empty">–</span>;
  return (
    <span className="vs-main" title={`${ahead} ahead of ${base}, ${behind} behind ${base}`}>
      <span className="ahead">&#8593; {ahead}</span>
      <span className="behind">&#8595; {behind}</span>
    </span>
  );
}

// Branch name with its tags below it: the JIRA key pulled from the name, then DEFAULT / PROTECTED.
function BranchCell({ name, defaultBranch, showDefault }: { name: string; defaultBranch?: string; showDefault?: boolean }) {
  const key = jiraKey(name);
  const isDefault = showDefault && name === defaultBranch;
  const prot = isProtected(name, defaultBranch);
  return (
    <div className="bcell">
      <span className="bname">{name}</span>
      {(key || isDefault || prot) && (
        <span className="tags">
          {key && <span className="pill-jira" title={`JIRA ticket ${key}`}><TicketIcon />{key}</span>}
          {isDefault && <span className="tag-default">DEFAULT</span>}
          {prot && <span className="tag-protected">PROTECTED</span>}
        </span>
      )}
    </div>
  );
}

interface Props {
  repo: RepoStatus;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onCommit: () => void;
}

// One tracked repo: its main row plus hidden rows for its other local branches.
export function RepoRow({ repo: r, expanded, onToggle, onDelete, onCommit }: Props) {
  const deletable = deletableBranches(r);
  const dot = r.error ? "dot-error" : r.uncommitted ? "dot-dirty" : "dot-clean";
  const repoCell = (
    <td className="repo">
      <div className="repo-name mono"><span className={`dot ${dot}`} aria-hidden="true" />{r.name}</div>
      <div className="path mono">{r.path}</div>
      <div className="actions">
        <OpenButton repoPath={r.path} target="folder" />
        <OpenButton repoPath={r.path} target="code" />
        {deletable.length > 0 && (
          <button type="button" className="delete-branches" aria-label={`Delete local branches in ${r.name}`} onClick={onDelete}>
            <TrashIcon />Delete branches <span className="n">{deletable.length}</span>
          </button>
        )}
      </div>
    </td>
  );

  if (r.error) {
    return (
      <tr className="repo-row">
        {repoCell}
        <td colSpan={5} className="empty">{r.error}</td>
      </tr>
    );
  }

  const others = r.otherBranches ?? [];
  return (
    <>
      <tr className="repo-row">
        {repoCell}
        <td className="mono" data-label="Branch">
          {r.branch
            ? <BranchCell name={r.branch} defaultBranch={r.defaultBranch} />
            : <span className="empty">(detached @ {r.sha})</span>}
        </td>
        <td data-label="Uncommitted">
          {r.uncommitted
            ? (
              <button type="button" className="badge badge-dirty badge-btn" aria-label={`Commit ${r.uncommitted} changed file${r.uncommitted === 1 ? "" : "s"} in ${r.name}`} onClick={onCommit}>
                {r.uncommitted} file{r.uncommitted === 1 ? "" : "s"}
              </button>
            )
            : <span className="badge badge-clean">Clean</span>}
        </td>
        <td data-label="Pull request"><PrCell pr={r.pr} pushed={r.pushed} error={r.prError} isDefault={r.branch === r.defaultBranch} /></td>
        <td data-label="vs default"><VsPill ahead={r.ahead} behind={r.behind} base={r.defaultBranch} /></td>
        <td data-label="Branches">
          {others.length
            ? <button type="button" className="toggle" aria-expanded={expanded} onClick={onToggle}>Branches <span className="count">{others.length}</span></button>
            : <span className="empty">No other branches</span>}
        </td>
      </tr>
      {/* Uncommitted changes belong to the checked-out branch only, so other-branch rows don't show them. */}
      {others.map((b) => (
        <tr key={b.name} className="branch-row" hidden={!expanded}>
          <td className="spacer" />
          <td className="mono" data-label="Branch">
            <BranchCell name={b.name} defaultBranch={r.defaultBranch} showDefault />
          </td>
          <td className="spacer"><span className="empty">–</span></td>
          <td data-label="Pull request"><PrCell pr={b.pr} pushed={b.pushed} error={r.prError} isDefault={b.name === r.defaultBranch} /></td>
          <td data-label="vs default">
            {b.name === r.defaultBranch ? <span className="empty">baseline</span> : <VsPill ahead={b.ahead} behind={b.behind} base={r.defaultBranch} />}
          </td>
          <td className="spacer" />
        </tr>
      ))}
    </>
  );
}
