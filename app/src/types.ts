// Shapes shared by the server (src/server.ts) and the React client (client/src).

// The open pull request for a branch, from GitHub via `gh api graphql`.
export interface PullRequest {
  number: number;
  url: string;
  isDraft: boolean;
  conflicts: boolean; // GitHub reports a merge conflict with the base branch
  reviewDecision?: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED"; // undefined: no review required
  approvals: number;
  requiredApprovals?: number; // from the base branch's protection rule; undefined when unknown
  changeRequests: number;
  checks?: "passed" | "failed" | "pending"; // undefined: the PR has no checks
  failedChecks: number;
  threads: number; // review comment threads
  unresolvedThreads: number;
}

export interface BranchInfo {
  name: string;
  sha: string;
  subject: string;
  lastModified: string;
  ahead?: number; // vs the default branch; undefined when that branch doesn't exist
  behind?: number;
  merged?: boolean; // true when merging it into the default branch changes nothing; undefined when unknown
  pr?: PullRequest; // its open pull request, if any
  pushed?: boolean; // the branch exists on origin
}

// Who `git commit` will record as author in a repo, from git config.
export interface GitIdentity {
  name?: string;
  email?: string;
  source?: "repo" | "global"; // where the name or email is set: the repo's own config, or user/system config
}

export interface RepoStatus {
  name: string;
  path: string;
  branch?: string; // undefined when HEAD is detached
  sha?: string;
  subject?: string;
  lastModified?: string;
  uncommitted?: number; // files with staged, unstaged or untracked changes
  otherBranches?: BranchInfo[]; // local branches other than the checked-out one, newest first
  defaultBranch?: string; // the branch ahead/behind are measured against
  ahead?: number; // commits on HEAD that are not on the default branch
  behind?: number; // commits on the default branch that are not on HEAD
  pr?: PullRequest; // the checked-out branch's open pull request, if any
  pushed?: boolean; // the checked-out branch exists on origin
  identity?: GitIdentity; // who commits here will be attributed to
  prError?: string; // why pull requests could not be loaded (no remote configured, gh failed)
  error?: string;
}

export interface DeleteResult {
  name: string;
  deleted: boolean;
  error?: string;
}

// GET /api/status
export interface StatusResponse {
  repos: RepoStatus[];
  sync?: SyncResponse; // the last default-branch sync, timed or manual; undefined until one has finished
}

// What a sync did with one repo's default branch.
export interface SyncResult {
  name: string; // the repo
  branch: string;
  outcome: "updated" | "current" | "skipped" | "failed";
  detail: string; // the new commits' range, or why the branch was not updated
}

// POST /sync-default-branches
export interface SyncResponse {
  syncedAt: string; // ISO, when the run finished
  results: SyncResult[];
}

// POST /delete-branches
export interface DeleteRequest {
  repo: string;
  branches: string[];
  force: boolean;
}

export interface DeleteResponse {
  results: DeleteResult[];
}

// GET /api/changes?repo=<path>: what the commit dialog shows.
export interface ChangedFile {
  path: string; // relative to the repo root, forward slashes
  status: "M" | "A" | "D" | "?"; // modified, added (new and staged), deleted, untracked
  staged: boolean; // this path has a change in the Git index
  unstaged: boolean; // this path has a working-tree change, including untracked files
  added?: number; // lines added / removed vs HEAD; undefined for untracked and binary files
  removed?: number;
}

export interface CommitInfo {
  sha: string; // short
  subject: string;
  when: string; // ISO
  pushed: boolean;
}

export interface ChangesResponse {
  branch?: string; // undefined when HEAD is detached
  files: ChangedFile[];
  commits: CommitInfo[]; // recent commits on HEAD, newest first
  unpushed: number; // commits on HEAD that are not on the upstream (or on origin, when there is no upstream)
  canPush: boolean; // the repo has an origin remote and a branch checked out
  identity: GitIdentity; // who a commit made now is attributed to
}

export type DiffComparison = "staged" | "unstaged";

export type FileDiffResponse =
  | { kind: "text"; patch: string }
  | { kind: "empty" | "binary" | "conflicted" | "too-large" | "unsupported" };

// POST /stage
export interface StageRequest {
  repo: string;
  file: string;
  staged: boolean;
}

// POST /commit
export interface CommitRequest {
  repo: string;
  message: string;
}

export interface CommitResponse {
  sha: string;
  author: string; // "Name <email>" recorded on the new commit
}
