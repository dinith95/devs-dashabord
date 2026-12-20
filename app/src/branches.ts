// Branch queries (list, drift against the default branch, merged check) and branch deletion.

import { git, currentBranch, errorDetails } from "./git.ts";
import type { BranchInfo, DeleteResult } from "./types";

// All local branches (refs/heads only), newest commit first.
export async function listBranches(repo: string): Promise<BranchInfo[]> {
  const SEP = "\t";
  const out = await git(
    repo, "for-each-ref", "--sort=-committerdate", "refs/heads",
    `--format=%(refname:short)${SEP}%(objectname:short)${SEP}%(committerdate:iso-strict)${SEP}%(subject)`,
  );
  if (!out) {
    return [];
  }
  return out.split("\n").map((line) => {
    const [name, sha, lastModified, ...subject] = line.split(SEP);
    return { name, sha, lastModified, subject: subject.join(SEP) };
  });
}

// Commits HEAD is ahead of / behind the LOCAL default branch (refs/heads/<base>, never origin/<base> or a tag).
// undefined when that local branch doesn't exist.
export async function aheadBehind(repo: string, base: string, head = "HEAD"): Promise<{ ahead: number; behind: number } | undefined> {
  try {
    const [behind, ahead] = (await git(repo, "rev-list", "--left-right", "--count", `refs/heads/${base}...${head}`)).split(/\s+/).map(Number);
    return { ahead, behind };
  } catch {
    return undefined;
  }
}

// True when the branch adds no diff to base: merging it would leave base's tree unchanged. This also
// catches squash/rebase-merged branches that are still "ahead" by commit count. false on conflicts
// or real changes; undefined when it can't be determined (missing base, git < 2.38).
export async function isContentMerged(repo: string, baseBranch: string, branch: string, ahead?: number): Promise<boolean | undefined> {
  if (ahead === 0) {
    return true;
  }
  const base = `refs/heads/${baseBranch}`; // the local default branch
  try {
    const baseTree = await git(repo, "rev-parse", `${base}^{tree}`);
    let merged: string;
    try {
      merged = await git(repo, "merge-tree", "--write-tree", base, `refs/heads/${branch}`);
    } catch (err) {
      if ((err as { code?: unknown }).code === 1) { // conflicts
        return false;
      }
      return undefined;
    }
    return merged.split(/\r?\n/)[0] === baseTree;
  } catch {
    return undefined;
  }
}

// Branch names that exist on origin (from the last fetch), so "not pushed" can be told apart from "no PR".
export async function pushedBranches(repo: string): Promise<Set<string>> {
  const out = await git(repo, "for-each-ref", "refs/remotes/origin", "--format=%(refname:lstrip=3)");
  return new Set(out ? out.split("\n").filter((n) => n && n !== "HEAD") : []);
}

// Branches that can never be deleted, in any repo (the client mirrors this list).
const PROTECTED_BRANCHES = ["main", "develop"];

// Deletes local branches in a tracked repo. The checked-out branch and the default branch are never
// deleted. A branch whose diff is not already in the default branch is only deleted when force is set.
// Branches verified as merged into the default branch are removed with -D, because `git branch -d`
// checks against HEAD (not the default branch) and would wrongly refuse them.
export async function deleteBranches(repo: string, defaultBranch: string, names: string[], force: boolean): Promise<DeleteResult[]> {
  const current = await currentBranch(repo);
  const existing = new Set((await listBranches(repo)).map((b) => b.name));
  const results: DeleteResult[] = [];
  for (const name of names) {
    if (!existing.has(name)) {
      results.push({ name, deleted: false, error: "Branch no longer exists" });
      continue;
    }
    if (name === current) {
      results.push({ name, deleted: false, error: "Checked out" });
      continue;
    }
    if (name === defaultBranch || PROTECTED_BRANCHES.includes(name)) {
      results.push({ name, deleted: false, error: "Protected branch" });
      continue;
    }
    const drift = await aheadBehind(repo, defaultBranch, name);
    const merged = drift ? await isContentMerged(repo, defaultBranch, name, drift.ahead) : undefined;
    if (!force && !merged) {
      results.push({ name, deleted: false, error: merged === false ? `Has changes not in ${defaultBranch}` : "Cannot confirm it is merged" });
      continue;
    }
    try {
      await git(repo, "branch", "-D", "--", name);
      results.push({ name, deleted: true });
    } catch (err) {
      results.push({ name, deleted: false, error: errorDetails(err) });
    }
  }
  return results;
}
