// Who git will record as the author of a commit in a repo (user.name / user.email).

import { git } from "./git.ts";
import type { GitIdentity } from "./types";

// One git config value with the file it came from; undefined when unset.
async function configValue(repo: string, key: string): Promise<{ value: string; local: boolean } | undefined> {
  try {
    const out = await git(repo, "config", "--show-origin", "--get", key); // "file:<path>\t<value>"
    const tab = out.indexOf("\t");
    // A repo-level value prints as a relative "file:.git/config", so drop the "file:" prefix before matching.
    const origin = out.slice(0, tab).replace(/^file:/, "").replace(/\\/g, "/");
    const value = out.slice(tab + 1).trim();
    return value ? { value, local: /(^|\/)\.git\/config(\.worktree)?$/.test(origin) } : undefined;
  } catch {
    return undefined;
  }
}

export async function gitIdentity(repo: string): Promise<GitIdentity> {
  const [name, email] = await Promise.all([configValue(repo, "user.name"), configValue(repo, "user.email")]);
  return { name: name?.value, email: email?.value, source: name?.local || email?.local ? "repo" : "global" };
}
