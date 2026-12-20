// The per-repo status row shown in the table (GET /api/status).

import path from "node:path";
import type { RepoConfig } from "./config.ts";
import { git, currentBranch, errorDetails } from "./git.ts";
import { listBranches, aheadBehind, isContentMerged, pushedBranches } from "./branches.ts";
import { openPullRequests } from "./pullRequests.ts";
import { gitIdentity } from "./identity.ts";
import type { RepoStatus } from "./types";

export async function repoStatus({ name: configuredName, path: repo, defaultBranch, remote }: RepoConfig): Promise<RepoStatus> {
  // The display name from repos.json, falling back to the folder name.
  const name = configuredName || path.basename(repo);
  try {
    const SEP = "\t";
    const [branch, log, uncommitted, branches, drift, pushed, prs, identity] = await Promise.all([
      currentBranch(repo), // undefined: detached HEAD
      git(repo, "log", "-1", `--format=%cI${SEP}%h${SEP}%s`),
      git(repo, "status", "--porcelain", "--untracked-files=all").then((out) => (out ? out.split("\n").length : 0)),
      listBranches(repo).catch(() => []), // the extra branch list must not break the row
      aheadBehind(repo, defaultBranch),
      pushedBranches(repo).catch(() => new Set<string>()),
      // A PR lookup failure only blanks the Pull request column, never the row.
      remote
        ? openPullRequests(remote).then((map) => ({ map, error: undefined }), (err) => ({ map: undefined, error: `PRs unavailable: ${errorDetails(err)}` }))
        : Promise.resolve({ map: undefined, error: "No remote in repos.json" }),
      gitIdentity(repo),
    ]);
    if (!log) {
      return { name, path: repo, branch, error: "No commits yet" };
    }
    const [lastModified, sha, ...subject] = log.split(SEP);
    const otherBranches = await Promise.all(
      branches
        .filter((b) => b.name !== branch)
        .map(async (b) => {
          const drift = await aheadBehind(repo, defaultBranch, b.name);
          const merged = drift ? await isContentMerged(repo, defaultBranch, b.name, drift.ahead) : undefined;
          return { ...b, ...drift, merged, pr: prs.map?.get(b.name), pushed: pushed.has(b.name) };
        }),
    );
    return {
      name, path: repo, branch, sha, subject: subject.join(SEP), lastModified, uncommitted, otherBranches, defaultBranch, ahead: drift?.ahead, behind: drift?.behind,
      pr: branch ? prs.map?.get(branch) : undefined, pushed: branch ? pushed.has(branch) : undefined, prError: prs.error, identity,
    };
  } catch (err) {
    return { name, path: repo, error: errorDetails(err) };
  }
}
