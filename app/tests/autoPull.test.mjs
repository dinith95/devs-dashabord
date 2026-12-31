import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("sync fast-forwards default branches, reports the rest and never overlaps", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "repo-status-sync-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (dir, ...args) => execFileSync("git", ["-C", join(root, dir), ...args], { encoding: "utf8", stdio: "pipe" }).trim();
  const init = (dir) => {
    mkdirSync(join(root, dir));
    git(dir, "init", "--quiet", "--template=", "-b", "main");
  };
  const commit = (dir, message) => git(dir, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", "commit", "--quiet", "--allow-empty", "-m", message);

  init("upstream");
  commit("upstream", "one");
  for (const name of ["checked-out", "other-branch", "diverged"]) {
    git(".", "clone", "--quiet", "upstream", name);
  }
  git("other-branch", "switch", "--quiet", "-c", "feature");
  commit("diverged", "local only");
  const divergedHead = git("diverged", "rev-parse", "main");
  commit("upstream", "two");
  const head = git("upstream", "rev-parse", "main");
  git(".", "clone", "--quiet", "upstream", "current");
  init("no-origin");
  commit("no-origin", "one");

  // repos.json is resolved relative to the entry script, so point that at the fixture before importing.
  const names = ["checked-out", "other-branch", "diverged", "current", "no-origin"];
  writeFileSync(join(root, "repos.json"), JSON.stringify(names.map((name) => ({ name, path: join(root, name) }))));
  process.argv[1] = join(root, "dist", "server.js");
  const { lastSync, syncDefaultBranches } = await import("../src/autoPull.ts");

  assert.equal(lastSync(), undefined);
  const first = syncDefaultBranches();
  assert.equal(syncDefaultBranches(), first); // joins the run in progress
  const response = await first;

  assert.deepEqual(response.results.map((r) => [r.name, r.outcome]), [
    ["checked-out", "updated"],
    ["other-branch", "updated"],
    ["diverged", "failed"],
    ["current", "current"],
    ["no-origin", "skipped"],
  ]);
  assert.equal(git("checked-out", "rev-parse", "main"), head);
  assert.equal(git("other-branch", "rev-parse", "main"), head);
  assert.equal(git("other-branch", "branch", "--show-current"), "feature");
  assert.equal(git("diverged", "rev-parse", "main"), divergedHead);
  assert.equal(lastSync(), response);
  assert.notEqual(syncDefaultBranches(), first); // a finished run is not reused
  await syncDefaultBranches();
});
