import type { PullRequest } from "../../../src/types";
import { approvalsText, checksText, plural, PR_LABEL, prState, type PrState } from "../utils/pr";
import { AlertIcon, CheckIcon, CommentIcon, ConflictIcon, CrossIcon, PencilIcon, PersonIcon } from "./icons";

const ICON: Record<PrState, () => React.JSX.Element> = {
  draft: PencilIcon,
  conflicts: ConflictIcon,
  changes: AlertIcon,
  "checks-failing": CrossIcon,
  approval: PersonIcon,
  ready: CheckIcon,
};

interface Props {
  pr?: PullRequest;
  pushed?: boolean;
  error?: string; // the repo's PR lookup failed or has no remote: show a dash with the reason
  isDefault?: boolean; // the default branch never has its own PR
}

// Pull request column: a status pill, then "#N · checks · approvals · comments".
export function PrCell({ pr, pushed, error, isDefault }: Props) {
  if (error) return <span className="empty" title={error}>–</span>;
  if (isDefault) return <span className="empty">–</span>;
  if (!pr) {
    return (
      <>
        <span className="empty">No PR</span>
        <div className="pr-meta">{pushed ? "No open PR" : "Branch not pushed"}</div>
      </>
    );
  }
  const state = prState(pr);
  const Icon = ICON[state];
  const checks = checksText(pr);
  return (
    <>
      <a className={`pr-pill pr-${state}`} href={pr.url} target="_blank" rel="noreferrer" title={`Open pull request #${pr.number}`}>
        <Icon />{PR_LABEL[state]}
      </a>
      <div className="pr-meta">
        <span className="pr-num">#{pr.number}</span>
        {state === "draft" ? (
          <span>Not ready for review</span>
        ) : (
          <>
            {checks && <span className={pr.checks === "failed" ? "pr-bad" : pr.checks === "passed" ? "pr-good" : undefined}>{checks}</span>}
            <span>{approvalsText(pr)}</span>
            {pr.changeRequests > 0 && <span>{plural(pr.changeRequests, "change request")}</span>}
            {pr.unresolvedThreads > 0 ? (
              <span className="cmt cmt-open" title={`${plural(pr.unresolvedThreads, "unresolved review comment")}`}>
                <CommentIcon />{pr.unresolvedThreads} unresolved
              </span>
            ) : (
              <span className="cmt cmt-done"><CommentIcon />{pr.threads ? "All comments resolved" : "No comments"}</span>
            )}
          </>
        )}
      </div>
    </>
  );
}
