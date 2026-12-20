import type { BranchInfo, GitIdentity, RepoStatus } from "../../../src/types";
import { deletableBranches, isProtected, jiraKey } from "../utils/branches";
import { OpenButton } from "./OpenButton";
import { PrCell } from "./PrCell";
import { TicketIcon, TrashIcon } from "./icons";

// "↑ ahead ↓ behind" pill; a dash when the default branch doesn't exist.
function VsPill({ ahead, behind, base }: { ahead?: number; behind?: number; base?: string }) {
  if (ahead === undefined) {
    return <span className="empty">–</span>;
  }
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
      <span className="bname mono">{name}</span>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      <div className="field-value">{children}</div>
    </div>
  );
}

// Who commits in this repo are attributed to, with where that identity is configured.
function IdentityCell({ identity }: { identity?: GitIdentity }) {
  if (!identity?.name || !identity.email) {
    return <span className="id-missing" title="Set user.name and user.email in git config; commits will fail">No git user set</span>;
  }
  const initials = identity.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  const repoLevel = identity.source === "repo";
  return (
    <div className="identity" title={`${identity.name} <${identity.email}>`}>
      <span className="avatar" aria-hidden="true">{initials}</span>
      <div className="id-text">
        <div className="id-top"><span className="id-label">Committing as</span><span className="id-name">{identity.name}</span></div>
        <div className="id-email mono">{identity.email}</div>
      </div>
      <span className={repoLevel ? "id-src id-src-repo" : "id-src"}>{repoLevel ? "Repo config" : "Global config"}</span>
    </div>
  );
}

// One other local branch inside an expanded card.
function BranchLine({ b, repo }: { b: BranchInfo; repo: RepoStatus }) {
  return (
    <li className="branch-line">
      <BranchCell name={b.name} defaultBranch={repo.defaultBranch} showDefault />
      <div><PrCell pr={b.pr} pushed={b.pushed} error={repo.prError} isDefault={b.name === repo.defaultBranch} /></div>
      <div>
        {b.name === repo.defaultBranch
          ? <span className="empty">baseline</span>
          : <VsPill ahead={b.ahead} behind={b.behind} base={repo.defaultBranch} />}
      </div>
    </li>
  );
}

interface Props {
  repo: RepoStatus;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onCommit: () => void;
}

// One tracked repo as a card: the repos.json name as the heading, its status fields, and a list of other local branches.
export function RepoCard({ repo: r, expanded, onToggle, onDelete, onCommit }: Props) {
  const deletable = deletableBranches(r);
  const dot = r.error ? "dot-error" : r.uncommitted ? "dot-dirty" : "dot-clean";
  const others = r.otherBranches ?? [];

  return (
    <article className="card">
      <header className="card-head">
        <div className="card-title">
          <h2 className="card-name"><span className={`dot ${dot}`} aria-hidden="true" />{r.name}</h2>
          <div className="path mono">{r.path}</div>
        </div>
        <div className="actions">
          <OpenButton repoPath={r.path} target="folder" />
          <OpenButton repoPath={r.path} target="code" />
          {deletable.length > 0 && (
            <button type="button" className="delete-branches" aria-label={`Delete local branches in ${r.name}`} onClick={onDelete}>
              <TrashIcon />Delete branches <span className="n">{deletable.length}</span>
            </button>
          )}
        </div>
      </header>

      {r.error ? (
        <p className="card-error">{r.error}</p>
      ) : (
        <>
          <div className="card-body">
            <Field label="Active branch">
              {r.branch
                ? <BranchCell name={r.branch} defaultBranch={r.defaultBranch} />
                : <span className="empty">(detached @ {r.sha})</span>}
            </Field>
            <Field label="Uncommitted">
              {r.uncommitted
                ? (
                  <button type="button" className="badge badge-dirty badge-btn" aria-label={`Commit ${r.uncommitted} changed file${r.uncommitted === 1 ? "" : "s"} in ${r.name}`} onClick={onCommit}>
                    {r.uncommitted} file{r.uncommitted === 1 ? "" : "s"}
                  </button>
                )
                : <span className="badge badge-clean">Clean</span>}
            </Field>
            <Field label="Pull request">
              <PrCell pr={r.pr} pushed={r.pushed} error={r.prError} isDefault={r.branch === r.defaultBranch} />
            </Field>
            <Field label={`vs ${r.defaultBranch ?? "default"}`}>
              <VsPill ahead={r.ahead} behind={r.behind} base={r.defaultBranch} />
            </Field>
          </div>

          <footer className="card-foot">
            {others.length
              ? <button type="button" className="toggle" aria-expanded={expanded} onClick={onToggle}>Branches <span className="count">{others.length}</span></button>
              : <span className="empty">No other branches</span>}
            {r.defaultBranch && <span className="foot-note">Default branch: {r.defaultBranch}</span>}
            <IdentityCell identity={r.identity} />
          </footer>

          {/* Uncommitted changes belong to the checked-out branch only, so the branch list doesn't show them. */}
          {expanded && others.length > 0 && (
            <ul className="branch-list">
              {others.map((b) => <BranchLine key={b.name} b={b} repo={r} />)}
            </ul>
          )}
        </>
      )}
    </article>
  );
}
