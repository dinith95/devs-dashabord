// Server settings and the repos.json loader.

import path from "node:path";
import { readFile } from "node:fs/promises";

export const PORT = process.env.PORT || 3000;

// How often the default branch of every tracked repo is fetched and fast-forwarded, in minutes.
// Set PULL_INTERVAL_MINUTES to change it; 0  turns auto-pull off.
const DEFAULT_PULL_INTERVAL_MINUTES = 10;
const pullMinutes = process.env.PULL_INTERVAL_MINUTES === undefined || process.env.PULL_INTERVAL_MINUTES === ""
  ? DEFAULT_PULL_INTERVAL_MINUTES
  : Number(process.env.PULL_INTERVAL_MINUTES);
export const PULL_INTERVAL_MINUTES =  pullMinutes > 0 ? pullMinutes : 0;

// The repos to track live in repos.json (a JSON array of absolute paths) at the project root,
// resolved relative to the entry script like client-dist/. Read per request, so edits show up without a restart.
export const REPOS_FILE = path.join(path.dirname(process.argv[1]), "..", "repos.json");

// A GitHub (or GitHub Enterprise) repository, parsed from a repos.json "remote" URL.
export interface GhRepo {
  host: string;
  owner: string;
  name: string;
}

export interface RepoConfig {
  name?: string; // display name from repos.json (used in logs); falls back to the folder name
  path: string;
  defaultBranch: string; // the branch each repo is compared against
  remote?: GhRepo; // where its pull requests are looked up; none: no PR lookup
}

const DEFAULT_BRANCH = "main";

// "https://cube.ghe.com/cube/data-customer-data(.git)" -> { host, owner, name }.
function parseRemote(url: string): GhRepo {
  let u: URL;
  try { u = new URL(url); } catch { throw new Error(`repos.json: "${url}" is not a URL`); }
  const [owner, name] = u.pathname.replace(/^\/+|\/+$/g, "").replace(/\.git$/, "").split("/");
  if (!/^https?:$/.test(u.protocol) || !owner || !name || u.pathname.split("/").filter(Boolean).length !== 2) {
    throw new Error(`repos.json: remote "${url}" must look like https://<host>/<owner>/<repo>`);
  }
  return { host: u.hostname, owner, name };
}

// Each entry is a path string (compared against "main") or { "path", "defaultBranch"?, "remote"? }.
export async function loadRepos(): Promise<RepoConfig[]> {
  const parsed: unknown = JSON.parse(await readFile(REPOS_FILE, "utf8"));
  const invalid = () => new Error('repos.json must be a JSON array of path strings or { "path", "defaultBranch", "remote" } objects');
  if (!Array.isArray(parsed)) {
    throw invalid();
  }
  return parsed.map((e): RepoConfig => {
    if (typeof e === "string") {
      return { path: e, defaultBranch: DEFAULT_BRANCH };
    }
    const optStr = (v: unknown) => v === undefined || typeof v === "string";
    if (e && typeof e.path === "string" && optStr(e.name) && optStr(e.defaultBranch) && optStr(e.remote)) {
      return { name: e.name || undefined, path: e.path, defaultBranch: e.defaultBranch || DEFAULT_BRANCH, remote: e.remote ? parseRemote(e.remote) : undefined };
    }
    throw invalid();
  });
}

// The tracked repo whose resolved path equals target, if any.
export async function findRepo(target: string): Promise<RepoConfig | undefined> {
  return (await loadRepos()).find((r) => path.resolve(r.path) === target);
}
