import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { changedFiles, commitStaged, fileDiff, setFileStaged } from "../src/changes.ts";

function fixture(t) {
  const repo = mkdtempSync(join(tmpdir(), "repo-status-changes-"));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
  git("init", "--quiet", "--template=");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.test");
  git("config", "commit.gpgsign", "false");
  git("config", "core.autocrlf", "false");
  const write = (file, content) => writeFileSync(join(repo, file), `${content}\n`);
  return { repo, git, write };
}

test("stage and unstage whole paths without changing the worktree", async (t) => {
  const { repo, git, write } = fixture(t);
  write("modified.txt", "original");
  write("deleted.txt", "original");
  git("add", "--all");
  git("commit", "--quiet", "-m", "Initial");
  write("modified.txt", "modified");
  unlinkSync(join(repo, "deleted.txt"));
  write("new[1].txt", "literal");
  write("new1.txt", "unrelated");

  const state = async () => Object.fromEntries((await changedFiles(repo))
    .map(({ path, status, staged }) => [path, [status, staged]]));
  const unstaged = {
    "modified.txt": ["M", false],
    "deleted.txt": ["D", false],
    "new[1].txt": ["?", false],
    "new1.txt": ["?", false],
  };
  assert.deepEqual(await state(), unstaged);

  for (const file of ["modified.txt", "deleted.txt", "new[1].txt"]) {
    await setFileStaged(repo, file, true);
  }
  assert.deepEqual(await state(), {
    ...unstaged,
    "modified.txt": ["M", true],
    "deleted.txt": ["D", true],
    "new[1].txt": ["A", true],
  });
  assert.equal(git("show", ":modified.txt"), "modified");

  for (const file of ["modified.txt", "deleted.txt", "new[1].txt"]) {
    await setFileStaged(repo, file, false);
  }
  assert.deepEqual(await state(), unstaged);
  assert.equal(git("diff", "--cached", "--name-only"), "");
});

test("initial staging can be undone", async (t) => {
  const { repo, git, write } = fixture(t);
  write("file[1].txt", "initial addition");
  await setFileStaged(repo, "file[1].txt", true);
  await setFileStaged(repo, "file[1].txt", false);
  assert.equal(git("ls-files"), "");
});

test("committing uses the index and leaves unstaged changes alone", async (t) => {
  const { repo, git, write } = fixture(t);
  write("mixed.txt", "original");
  write("unstaged.txt", "original");
  git("add", "-A");
  git("commit", "-qm", "Initial");

  write("mixed.txt", "staged content");
  write("added.txt", "staged addition");
  await setFileStaged(repo, "mixed.txt", true);
  await setFileStaged(repo, "added.txt", true);
  write("mixed.txt", "unstaged edit of staged file");
  write("unstaged.txt", "unstaged edit");
  write("untracked.txt", "not staged");

  const { sha } = await commitStaged(repo, "Commit the index");
  assert.equal(sha, git("rev-parse", "--short", "HEAD"));
  assert.equal(git("show", "HEAD:mixed.txt"), "staged content");
  assert.equal(git("show", "HEAD:added.txt"), "staged addition");
  assert.equal(git("show", "HEAD:unstaged.txt"), "original");
  const files = await changedFiles(repo);
  assert.deepEqual(files.map(({ path, staged, unstaged }) => [path, staged, unstaged]), [
    ["mixed.txt", false, true],
    ["unstaged.txt", false, true],
    ["untracked.txt", false, true],
  ]);
});

test("file previews distinguish staged content, working-tree edits, and untracked additions", async (t) => {
  const { repo, git, write } = fixture(t);
  write("file[1].txt", "original");
  write("file1.txt", "keep out of preview");
  git("add", "-A");
  git("commit", "-qm", "Initial");
  write("file[1].txt", "indexed");
  await setFileStaged(repo, "file[1].txt", true);
  write("file[1].txt", "working");
  write("file1.txt", "unrelated");
  write("-", "untracked");
  const before = git("status", "--porcelain");

  const staged = await fileDiff(repo, "file[1].txt", "staged");
  assert.equal(staged.kind, "text");
  assert.match(staged.patch, /^-original\n\+indexed$/m);
  assert.doesNotMatch(staged.patch, /working|unrelated/);
  const unstaged = await fileDiff(repo, "file[1].txt", "unstaged");
  assert.equal(unstaged.kind, "text");
  assert.match(unstaged.patch, /^-indexed\n\+working$/m);
  const fresh = await fileDiff(repo, "-", "unstaged");
  assert.equal(fresh.kind, "text");
  assert.match(fresh.patch, /^\+untracked$/m);
  assert.equal(await fileDiff(repo, "../other.txt", "unstaged"), null);
  assert.equal(git("status", "--porcelain"), before);
});

test("file previews handle the first commit, deletions, binary files and size limits", async (t) => {
  const { repo, git, write } = fixture(t);
  write("first.txt", "initial addition");
  await setFileStaged(repo, "first.txt", true);
  const initial = await fileDiff(repo, "first.txt", "staged");
  assert.equal(initial.kind, "text");
  assert.match(initial.patch, /^\+initial addition$/m);
  git("commit", "-qm", "Initial");
  unlinkSync(join(repo, "first.txt"));
  await setFileStaged(repo, "first.txt", true);
  const deletion = await fileDiff(repo, "first.txt", "staged");
  assert.equal(deletion.kind, "text");
  assert.match(deletion.patch, /^-initial addition$/m);

  write("first.txt", "recreated after deletion");
  const files = await changedFiles(repo);
  assert.equal(files.length, 1);
  assert.equal(files[0].staged, true);
  assert.equal(files[0].unstaged, true);
  const recreated = await fileDiff(repo, "first.txt", "unstaged");
  assert.equal(recreated.kind, "text");
  assert.match(recreated.patch, /^\+recreated after deletion$/m);

  writeFileSync(join(repo, "binary.dat"), Buffer.from([0, 1, 2, 255]));
  write("large.txt", "x".repeat(300 * 1024));
  assert.deepEqual(await fileDiff(repo, "binary.dat", "unstaged"), { kind: "binary" });
  assert.deepEqual(await fileDiff(repo, "large.txt", "unstaged"), { kind: "too-large" });
});
