// Open pull requests, read with the GitHub CLI (one GraphQL call per repo, cached briefly).

import { execFile } from "node:child_process";
import type { GhRepo } from "./config.ts";
import type { GitError } from "./git.ts";
import type { PullRequest } from "./types";

// Runs `gh` (no shell). On failure the error carries stderr and whatever gh printed on stdout:
// `gh api graphql` exits 1 on partial GraphQL errors but still prints the data it got.
function gh(...args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("gh", args, { maxBuffer: 10 * 1024 * 1024, timeout: 15000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const e = err as GitError & { stdout: string };
        e.stderr = (stderr || "").trim();
        e.stdout = stdout || "";
        if (e.code === "ENOENT") {
          e.stderr = "GitHub CLI (gh) is not on PATH";
        }
        return reject(e);
      }
      resolve(stdout);
    });
  });
}

const PR_QUERY = `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) {
      nodes {
        number url headRefName isDraft mergeable reviewDecision
        headRepositoryOwner { login }
        baseRef { branchProtectionRule { requiredApprovingReviewCount } }
        latestOpinionatedReviews(first: 50) { nodes { state } }
        reviewThreads(first: 100) { nodes { isResolved } }
        commits(last: 1) { nodes { commit { statusCheckRollup {
          state
          contexts(first: 100) { nodes { __typename ... on CheckRun { conclusion } ... on StatusContext { state } } }
        } } } }
      }
    }
  }
}`;

interface GqlPr {
  number: number;
  url: string;
  headRefName: string;
  isDraft: boolean;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
  reviewDecision: PullRequest["reviewDecision"] | null;
  headRepositoryOwner: { login: string } | null;
  baseRef: { branchProtectionRule: { requiredApprovingReviewCount: number | null } | null } | null;
  latestOpinionatedReviews: { nodes: { state: string }[] } | null;
  reviewThreads: { nodes: { isResolved: boolean }[] } | null;
  commits: { nodes: { commit: { statusCheckRollup: { state: string; contexts: { nodes: { conclusion?: string | null; state?: string }[] } } | null } }[] };
}

const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"]);

function toPullRequest(p: GqlPr): PullRequest {
  const reviews = p.latestOpinionatedReviews?.nodes ?? [];
  const threads = p.reviewThreads?.nodes ?? [];
  const rollup = p.commits.nodes[0]?.commit.statusCheckRollup;
  const checks = !rollup ? undefined : rollup.state === "SUCCESS" ? "passed" : rollup.state === "FAILURE" || rollup.state === "ERROR" ? "failed" : "pending";
  return {
    number: p.number,
    url: p.url,
    isDraft: p.isDraft,
    conflicts: p.mergeable === "CONFLICTING",
    reviewDecision: p.reviewDecision ?? undefined,
    approvals: reviews.filter((r) => r.state === "APPROVED").length,
    requiredApprovals: p.baseRef?.branchProtectionRule?.requiredApprovingReviewCount ?? undefined,
    changeRequests: reviews.filter((r) => r.state === "CHANGES_REQUESTED").length,
    checks,
    failedChecks: (rollup?.contexts.nodes ?? []).filter((c) => FAILED.has(c.conclusion ?? c.state ?? "")).length,
    threads: threads.length,
    unresolvedThreads: threads.filter((t) => !t.isResolved).length,
  };
}

// Open PRs keyed by head branch name, one GraphQL call per repo. Cached briefly so the 30s poll
// doesn't hit GitHub every time; a failed lookup isn't cached.
const PR_CACHE_MS = 60_000;
const prCache = new Map<string, { at: number; prs: Promise<Map<string, PullRequest>> }>();

export function openPullRequests({ host, owner, name }: GhRepo): Promise<Map<string, PullRequest>> {
  const key = `${host}/${owner}/${name}`.toLowerCase();
  const hit = prCache.get(key);
  if (hit && Date.now() - hit.at < PR_CACHE_MS) {
    return hit.prs;
  }
  const prs = (async () => {
    let out: string;
    try {
      out = await gh("api", "graphql", "--hostname", host, "-f", `query=${PR_QUERY}`, "-f", `owner=${owner}`, "-f", `name=${name}`);
    } catch (err) {
      out = (err as { stdout?: string }).stdout || "";
      if (!out.includes('"pullRequests"')) { // nothing usable came back
        throw err;
      }
    }
    const nodes: GqlPr[] = JSON.parse(out).data?.repository?.pullRequests?.nodes ?? [];
    const map = new Map<string, PullRequest>();
    // Newest first; a PR from the repo itself wins over a fork's PR with the same branch name.
    const own = (p: GqlPr) => p.headRepositoryOwner?.login.toLowerCase() === owner.toLowerCase();
    for (const p of [...nodes.filter(own), ...nodes.filter((p) => !own(p))]) {
      if (!map.has(p.headRefName)) {
        map.set(p.headRefName, toPullRequest(p));
      }
    }
    return map;
  })();
  prCache.set(key, { at: Date.now(), prs });
  prs.catch(() => prCache.delete(key));
  return prs;
}
