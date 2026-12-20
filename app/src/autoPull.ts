// Periodically fetches each tracked repo's default branch from origin and fast-forwards the local copy.
// Never forces: a diverged branch, or local changes that would be overwritten, are skipped and logged.

import path from "node:path";
import { PULL_INTERVAL_MINUTES, loadRepos, type RepoConfig } from "./config.ts";
import { git, gitRaw, currentBranch, errorDetails } from "./git.ts";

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

async function pullDefaultBranch(repo: RepoConfig): Promise<string> {
  const dir = path.resolve(repo.path);
  const branch = repo.defaultBranch;
  const before = await git(dir, "rev-parse", "--verify", "-q", `refs/heads/${branch}`).catch(() => undefined);
  if (!before) {
    return `${branch}: not updated (no local branch)`;
  }
  const remotes = (await git(dir, "remote")).split(/\r?\n/);
  if (!remotes.includes("origin")) {
    return `${branch}: not updated (no origin remote)`;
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
    return `${branch}: not updated (already up to date)`;
  }
  return `${branch}: updated ${before.slice(0, 7)} -> ${after.slice(0, 7)}`;
}

async function pullAll(): Promise<void> {
  let repos: RepoConfig[];
  try {
    repos = await loadRepos();
  } catch (err) {
    log(`cannot read repos.json: ${errorDetails(err)}`);
    return;
  }
  log("started");
  for (const repo of repos) {
    const name = repo.name || path.basename(path.resolve(repo.path));
    try {
      log(`${name}: ${await pullDefaultBranch(repo)}`);
    } catch (err) {
      // Keep the last line of git's output: the reason, not the "From <url>" progress lines.
      const reason = errorDetails(err).split(/\r?\n/).filter(Boolean).pop() ?? "unknown error";
      log(`${name}: ${repo.defaultBranch}: failed (${reason})`);
    }
  }
}

// Runs once now, then again PULL_INTERVAL_MINUTES after each run finishes (so runs never overlap).
export function startAutoPull(): void {
  if (!PULL_INTERVAL_MINUTES) {
    log("disabled (PULL_INTERVAL_MINUTES=0)");
    return;
  }
  log(`default branches will be pulled every ${PULL_INTERVAL_MINUTES} min`);
  const run = async () => {
    try {
      await pullAll();
    } finally {
      setTimeout(run, PULL_INTERVAL_MINUTES * 60_000);
    }
  };
  void run();
}
