// Thin wrappers around the git CLI (execFile, no shell, so no injection).

import { execFile, type ExecFileException } from "node:child_process";

export type GitError = ExecFileException & { stderr: string };

export function gitRaw(repo: string, args: string[], opts: { timeout?: number; env?: NodeJS.ProcessEnv; maxBuffer?: number; allowDiffExitCode?: boolean } = {}): Promise<string> {
  const { allowDiffExitCode, ...execOptions } = opts;
  return new Promise((resolve, reject) => {
    execFile("git", ["-C", repo, ...args], { maxBuffer: 10 * 1024 * 1024, ...execOptions }, (err, stdout, stderr) => {
      if (allowDiffExitCode && err?.code === 1 && !stderr.trim()) {
        return resolve(stdout);
      }
      if (err) {
        (err as GitError).stderr = (stderr || "").trim();
        return reject(err);
      }
      resolve(stdout);
    });
  });
}

export const git = (repo: string, ...args: string[]): Promise<string> => gitRaw(repo, args).then((out) => out.trim());

// The checked-out branch, or undefined on a detached HEAD.
export const currentBranch = (repo: string): Promise<string | undefined> =>
  git(repo, "symbolic-ref", "--short", "-q", "HEAD").catch(() => undefined);

export function errorDetails(err: unknown): string {
  const e = err as Partial<GitError> | undefined;
  return e?.stderr || e?.message || String(err);
}
