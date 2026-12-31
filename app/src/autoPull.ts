// Fetches each tracked repo's default branch from origin and fast-forwards the local copy, on a timer and on demand.
// Never forces: a diverged branch, or local changes that would be overwritten, are skipped and logged.

import path from "node:path";
import { PULL_INTERVAL_MINUTES, loadRepos, type RepoConfig } from "./config.ts";
import { git, gitRaw, currentBranch, errorDetails } from "./git.ts";
import type { SyncResponse, SyncResult } from "./types";

const FETCH_OPTIONS = { timeout: 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } };

// The timestamp is grey and the [auto-pull] tag is cyan (each service tag gets its own colour); the rest of the line stays plain.
// Colour only when writing to a terminal and NO_COLOR is not set.
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const grey = (text: string) => (useColor ? `\x1b[90m${text}\x1b[0m` : text);
const tag = useColor ? "\x1b[36m[auto-pull]\x1b[0m" : "[auto-pull]";

// Console line prefixed with the local date and time, e.g. "2026-12-18 14:05:09".
function log(message: string): void {
  const stamp = new Date().toLocaleString("sv"); // local time as "2026-12-18 14:05:09"
  console.log(`${grey(stamp)} ${tag} ${message}`);
}

async function pullDefaultBranch(repo: RepoConfig): Promise<Pick<SyncResult, "outcome" | "detail">> {
  const dir = path.resolve(repo.path);
  const branch = repo.defaultBranch;
  const before = await git(dir, "rev-parse", "--verify", "-q", `refs/heads/${branch}`).catch(() => undefined);
  if (!before) {
    return { outcome: "skipped", detail: "no local branch" };
  }
  const remotes = (await git(dir, "remote")).split(/\r?\n/);
  if (!remotes.includes("origin")) {
    return { outcome: "skipped", detail: "no origin remote" };
  }

  if ((await currentBranch(dir)) === branch) {
    // Checked out: fast-forward the working tree too. --ff-only never merges and leaves the tree alone on conflict.
    await gitRaw(dir, ["fetch", "origin", branch], FETCH_OPTIONS);
    await gitRaw(dir, ["merge", "--ff-only", "FETCH_HEAD"], { timeout: 60_000 });
  } else {
    // Not checked out: update just the branch ref; git refuses anything but a fast-forward.
    await gitRaw(dir, ["fetch", "origin", `${branch}:${branch}`], FETCH_OPTIONS);
  }

  const after = await git(dir, "rev-parse", `refs/heads/${branch}`);
  if (after === before) {
    return { outcome: "current", detail: "already up to date" };
  }
  return { outcome: "updated", detail: `${before.slice(0, 7)} -> ${after.slice(0, 7)}` };
}

const LOG_PREFIX: Record<SyncResult["outcome"], (detail: string) => string> = {
  updated: (detail) => `updated ${detail}`,
  current: (detail) => `not updated (${detail})`,
  skipped: (detail) => `not updated (${detail})`,
  failed: (detail) => `failed (${detail})`,
};

async function pullAll(): Promise<SyncResponse> {
  const repos = await loadRepos();
  const results: SyncResult[] = [];
  log("started");
  for (const repo of repos) {
    const name = repo.name || path.basename(path.resolve(repo.path));
    const branch = repo.defaultBranch;
    let result: SyncResult;
    try {
      result = { name, branch, ...(await pullDefaultBranch(repo)) };
    } catch (err) {
      // Keep the last line of git's output: the reason, not the "From <url>" progress lines.
      const reason = errorDetails(err).split(/\r?\n/).filter(Boolean).pop() ?? "unknown error";
      result = { name, branch, outcome: "failed", detail: reason };
    }
    results.push(result);
    log(`${name}: ${branch}: ${LOG_PREFIX[result.outcome](result.detail)}`);
  }
  return { syncedAt: new Date().toISOString(), results };
}

let running: Promise<SyncResponse> | undefined;
let last: SyncResponse | undefined;

// The last finished sync, for GET /api/status.
export const lastSync = (): SyncResponse | undefined => last;

// Syncs every tracked repo now. Runs never overlap: a call made during a run joins it.
// Rejects only when repos.json can't be read; a repo that fails is reported in the results.
export function syncDefaultBranches(): Promise<SyncResponse> {
  running ??= pullAll()
    .then((response) => (last = response))
    .finally(() => { running = undefined; });
  return running;
}

// Runs once now, then again PULL_INTERVAL_MINUTES after each run finishes.
export function startAutoPull(): void {
  if (!PULL_INTERVAL_MINUTES) {
    log("disabled (PULL_INTERVAL_MINUTES=0)");
    return;
  }
  log(`default branches will be pulled every ${PULL_INTERVAL_MINUTES} min`);
  const run = async () => {
    try {
      await syncDefaultBranches();
    } catch (err) {
      log(`cannot read repos.json: ${errorDetails(err)}`);
    } finally {
      setTimeout(run, PULL_INTERVAL_MINUTES * 60_000);
    }
  };
  void run();
}
