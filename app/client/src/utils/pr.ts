import type { PullRequest } from "../../../src/types";

export type PrState = "draft" | "conflicts" | "changes" | "checks-failing" | "approval" | "ready";

// The one status a PR shows: the first that applies, in this order.
export function prState(pr: PullRequest): PrState {
  if (pr.isDraft) return "draft";
  if (pr.conflicts) return "conflicts";
  if (pr.reviewDecision === "CHANGES_REQUESTED") return "changes";
  if (pr.checks === "failed") return "checks-failing";
  if (pr.reviewDecision === "REVIEW_REQUIRED" || (pr.requiredApprovals !== undefined && pr.approvals < pr.requiredApprovals)) return "approval";
  return "ready"; // no reviewDecision means the base branch doesn't require reviews
}

export const PR_LABEL: Record<PrState, string> = {
  draft: "Draft",
  conflicts: "Merge conflicts",
  changes: "Changes requested",
  "checks-failing": "Checks failing",
  approval: "Approval needed",
  ready: "Ready to merge",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "1 of 2 approvals", or "2 approvals" when the required count isn't known.
export function approvalsText(pr: PullRequest): string {
  return pr.requiredApprovals ? `${pr.approvals} of ${plural(pr.requiredApprovals, "approval")}` : plural(pr.approvals, "approval");
}

export function checksText(pr: PullRequest): string | undefined {
  if (pr.checks === "passed") return "Checks passed";
  if (pr.checks === "pending") return "Checks running";
  if (pr.checks === "failed") return pr.failedChecks ? `${plural(pr.failedChecks, "check")} failed` : "Checks failed";
  return undefined;
}

export { plural };
