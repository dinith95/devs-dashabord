import type { BranchInfo, RepoStatus } from "../../../src/types";

// Moved here from the server's old row() renderer.

// 0 = merged, > 0 = has changes not in the default branch, -1 = merge status unknown.
export function unmergedCount(b: BranchInfo): number {
  if (b.merged) return 0;
  if (b.merged === false) return Math.max(b.ahead ?? 1, 1);
  return -1;
}

// Merged by content but still "ahead" by commit count: squash or rebase merge.
export const isSquashMerged = (b: BranchInfo): boolean => !!b.merged && !!b.ahead;

// Never deletable in any repo (mirrored by the server). The repo's configured default branch is protected too.
export const PROTECTED_BRANCHES: readonly string[] = ["main", "develop"];
export const isProtected = (name: string, defaultBranch?: string): boolean =>
  PROTECTED_BRANCHES.includes(name) || name === defaultBranch;

// Branches the delete dialog can offer: every other local branch except protected ones.
export const deletableBranches = (r: RepoStatus): BranchInfo[] =>
  (r.otherBranches ?? []).filter((b) => !isProtected(b.name, r.defaultBranch));

// JIRA key in a branch name, e.g. "feature/CPDEVO-4821-add-login" -> "CPDEVO-4821". Case-insensitive, shown
// upper case; the first key wins. The key starts with two letters, so "release/2026-11" and "v2-3" have none.
const JIRA_KEY = /(?:^|[^A-Za-z0-9])([A-Za-z]{2,}[A-Za-z0-9]*-\d+)(?![A-Za-z0-9])/;
export function jiraKey(branch: string): string | undefined {
  return JIRA_KEY.exec(branch)?.[1].toUpperCase();
}
