// Changed files, recent commits, and the commit / push actions.

import { lstat, realpath } from "node:fs/promises";
import path from "node:path";
import { git, gitRaw, currentBranch } from "./git.ts";
import { gitIdentity } from "./identity.ts";
import type { ChangedFile, ChangesResponse, CommitResponse, DiffComparison, FileDiffResponse } from "./types";

const UNMERGED = new Set(["DD", "AU", "UD", "UA", "DU", "AA", "UU"]);
const READ_GIT = { timeout: 5_000, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } };
const PATCH_LIMIT = 256 * 1024;

async function fileStatuses(repo: string) {
  const status = await gitRaw(repo, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"], READ_GIT);
  const files = new Map<string, { xy: string; untracked: boolean }>();
  for (const rec of status.split("\0")) {
    if (rec.length < 4) {
      continue;
    }
    const xy = rec.slice(0, 2);
    const file = rec.slice(3);
    const old = files.get(file);
    // A staged deletion can share a path with a newly recreated untracked file.
    files.set(file, {
      xy: xy === "??" && old ? old.xy : xy,
      untracked: xy === "??" || old?.untracked === true,
    });
  }
  return files;
}

// Renames are reported as a delete plus an add. Counts are for the whole path versus HEAD.
export async function changedFiles(repo: string): Promise<ChangedFile[]> {
  const [statuses, numstat] = await Promise.all([
    fileStatuses(repo),
    gitRaw(repo, ["diff", "HEAD", "--numstat", "-z", "--no-renames"]).catch(() => ""),
  ]);
  const counts = new Map<string, { added: number; removed: number }>();
  for (const rec of numstat.split("\0")) {
    const m = /^(\d+|-)\t(\d+|-)\t(.+)$/s.exec(rec);
    if (m && m[1] !== "-" && m[2] !== "-") {
      counts.set(m[3], { added: Number(m[1]), removed: Number(m[2]) });
    }
  }
  const files: ChangedFile[] = [];
  for (const [file, { xy, untracked }] of statuses) {
    const st: ChangedFile["status"] = xy === "??" ? "?" : xy.includes("D") ? "D" : xy[0] === "A" ? "A" : "M";
    const staged = st !== "?" && xy[0] !== " " && !UNMERGED.has(xy);
    files.push({ path: file, status: st, staged, unstaged: untracked || xy[1] !== " ", ...counts.get(file) });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export async function fileDiff(repo: string, file: string, comparison: DiffComparison): Promise<FileDiffResponse | null> {
  const status = (await fileStatuses(repo)).get(file);
  if (!status) {
    return null;
  }
  if (UNMERGED.has(status.xy)) {
    return { kind: "conflicted" };
  }
  const untracked = comparison === "unstaged" && status.untracked;
  if (untracked) {
    const root = await realpath(repo);
    const target = path.join(root, file);
    const stat = await lstat(target);
    if (!stat.isFile()) {
      return { kind: "unsupported" };
    }
    const resolved = await realpath(target);
    const relative = path.relative(root, resolved);
    if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      return { kind: "unsupported" };
    }
    if (stat.size > PATCH_LIMIT) {
      return { kind: "too-large" };
    }
  }
  const args = ["--literal-pathspecs", "diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--submodule=short", "--patch", "--unified=3"];
  if (untracked) {
    args.push("--no-index", "--", "/dev/null", `./${file}`);
  } else {
    if (comparison === "staged") {
      args.push("--cached");
    }
    args.push("--", file);
  }
  let patch: string;
  try {
    patch = await gitRaw(repo, args, { ...READ_GIT, maxBuffer: PATCH_LIMIT, allowDiffExitCode: untracked });
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
      return { kind: "too-large" };
    }
    throw err;
  }
  if (patch.split("\n", 4_001).length > 4_000) {
    return { kind: "too-large" };
  }
  if (/^Binary files .* differ\r?$/m.test(patch)) {
    return { kind: "binary" };
  }
  if (/^@@ /m.test(patch)) {
    return { kind: "text", patch };
  }
  return { kind: patch ? "unsupported" : "empty" };
}

// The changed files, the last few commits, and how many commits are not pushed yet.
export async function repoChanges(repo: string): Promise<ChangesResponse> {
  const T = "\t";
  const [branch, upstream, remotes, identity] = await Promise.all([
    currentBranch(repo),
    git(repo, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}").catch(() => undefined),
    git(repo, "remote").catch(() => ""),
    gitIdentity(repo),
  ]);
  const hasOrigin = remotes.split("\n").includes("origin");
  // With no upstream, a commit counts as unpushed when no origin branch has it.
  const unpushedRefs = upstream ? ["HEAD", "--not", "@{u}"] : ["HEAD", "--not", "--remotes=origin"];
  const [files, unpushedOut, log] = await Promise.all([
    changedFiles(repo),
    hasOrigin ? git(repo, "rev-list", ...unpushedRefs).catch(() => "") : Promise.resolve(""),
    git(repo, "log", "-n", "5", `--format=%H${T}%h${T}%cI${T}%s`).catch(() => ""),
  ]);
  const unpushed = new Set(unpushedOut ? unpushedOut.split("\n") : []);
  const commits = log
    ? log.split("\n").map((line) => {
        const [full, sha, when, ...subject] = line.split(T);
        return { sha, subject: subject.join(T), when, pushed: !unpushed.has(full) };
      })
    : [];
  return { branch, files, commits, unpushed: unpushed.size, canPush: hasOrigin && !!branch, identity };
}

export async function setFileStaged(repo: string, file: string, staged: boolean): Promise<void> {
  const args = staged ? ["add", "-A"] : ["reset", "--quiet"];
  await git(repo, "--literal-pathspecs", ...args, "--", file);
}

export async function commitStaged(repo: string, message: string): Promise<CommitResponse> {
  const identity = await gitIdentity(repo);
  if (!identity.name || !identity.email) {
    throw new Error("No git author configured: set user.name and user.email (git config) before committing.");
  }
  await git(repo, "commit", "-m", message);
  const author = await git(repo, "log", "-1", "--format=%an <%ae>");
  return { sha: await git(repo, "rev-parse", "--short", "HEAD"), author };
}

// Pushes the checked-out branch; never forces. A branch without an upstream is published to origin.
// GIT_TERMINAL_PROMPT=0 makes a missing credential fail instead of waiting for input.
export async function pushBranch(repo: string): Promise<void> {
  const branch = await currentBranch(repo);
  if (!branch) {
    throw new Error("HEAD is detached: nothing to push");
  }
  const hasUpstream = await git(repo, "rev-parse", "--abbrev-ref", "@{u}").then(() => true, () => false);
  const args = hasUpstream ? ["push"] : ["push", "--set-upstream", "origin", branch];
  await gitRaw(repo, args, { timeout: 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
}
