// Branch tracker for the local git repos listed in repos.json.
// Serves a JSON API (GET /api/status plus the POST actions) and the built React client from client-dist/.
// Zero runtime dependencies. Requires git on PATH.
//
// This file is the entry point and router only; the logic lives in sibling modules:
//   config.ts (repos.json), git.ts, branches.ts, pullRequests.ts, status.ts, changes.ts,
//   autoPull.ts (default-branch sync), openers.ts (Explorer / VS Code), static.ts (client files), http.ts (response helpers).
//
// Usage:  npm start                      (builds server + client, then runs dist/server.js)
//    or:  node src/server.ts             (Node's built-in type stripping, no build; pair with `npm run dev:client`)
//    Default port is 3000; set PORT to change it.

import http from "node:http";
import path from "node:path";
import { PORT, REPOS_FILE, loadRepos, findRepo } from "./config.ts";
import { errorDetails } from "./git.ts";
import { deleteBranches } from "./branches.ts";
import { repoStatus } from "./status.ts";
import { changedFiles, repoChanges, fileDiff, setFileStaged, commitStaged, pushBranch } from "./changes.ts";
import { openInExplorer, openInVsCode } from "./openers.ts";
import { lastSync, startAutoPull, syncDefaultBranches } from "./autoPull.ts";
import { sendIndex, sendAsset } from "./static.ts";
import { sendText, sendJson, readBody } from "./http.ts";
import type { ChangesResponse, CommitRequest, DeleteResponse, StageRequest, StatusResponse, SyncResponse } from "./types";

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url?.toString() || "", `http://${req.headers.host}`);
  try {
    if (req.method === "GET" && url.pathname === "/api/status") {
      const repos = await loadRepos();
      const data = await Promise.all(repos.map((r) => repoStatus({ ...r, path: path.resolve(r.path) })));
      return sendJson(res, { repos: data, sync: lastSync() } satisfies StatusResponse);
    }

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return sendIndex(res);
    }

    if (req.method === "GET" && url.pathname.startsWith("/assets/")) {
      return sendAsset(res, url.pathname);
    }

    if (req.method === "POST" && (url.pathname === "/open" || url.pathname === "/open-vscode")) {
      // The custom header forces a CORS preflight, so other websites can't trigger this cross-site.
      if (req.headers["x-requested-with"] !== "repo-status") {
        return sendText(res, 403, "Forbidden");
      }
      if (process.platform !== "win32") {
        return sendText(res, 501, "Only supported on Windows");
      }
      const target = path.resolve(url.searchParams.get("repo") || "");
      if (!(await findRepo(target))) {
        return sendText(res, 403, "Not a tracked repo");
      }
      await (url.pathname === "/open-vscode" ? openInVsCode(target) : openInExplorer(target));
      res.writeHead(204);
      return res.end();
    }

    if (req.method === "POST" && url.pathname === "/delete-branches") {
      if (req.headers["x-requested-with"] !== "repo-status") {
        return sendText(res, 403, "Forbidden");
      }
      let body: { repo?: unknown; branches?: unknown; force?: unknown };
      try { body = JSON.parse(await readBody(req)); } catch { return sendText(res, 400, "Invalid JSON"); }
      if (typeof body.repo !== "string" || !Array.isArray(body.branches) || !body.branches.every((b) => typeof b === "string" && b && !b.startsWith("-"))) {
        return sendText(res, 400, "Expected { repo, branches: string[], force?: boolean }");
      }
      const target = path.resolve(body.repo);
      const cfg = await findRepo(target);
      if (!cfg) {
        return sendText(res, 403, "Not a tracked repo");
      }
      const results = await deleteBranches(target, cfg.defaultBranch, body.branches as string[], body.force === true);
      return sendJson(res, { results } satisfies DeleteResponse);
    }

    if (req.method === "GET" && url.pathname === "/api/changes") {
      const target = path.resolve(url.searchParams.get("repo") || "");
      if (!(await findRepo(target))) {
        return sendText(res, 403, "Not a tracked repo");
      }
      return sendJson(res, await repoChanges(target) satisfies ChangesResponse);
    }

    if (req.method === "GET" && url.pathname === "/api/changes/diff") {
      res.setHeader("Cache-Control", "no-store");
      const repo = url.searchParams.get("repo");
      const file = url.searchParams.get("file");
      const comparison = url.searchParams.get("comparison");
      if (!repo || !file || (comparison !== "staged" && comparison !== "unstaged")) {
        return sendText(res, 400, "Expected repo, file, and a staged or unstaged comparison");
      }
      const target = path.resolve(repo);
      if (!(await findRepo(target))) {
        return sendText(res, 403, "Not a tracked repo");
      }
      const diff = await fileDiff(target, file, comparison);
      if (!diff) {
        return sendText(res, 409, "The file is no longer in the changes list.");
      }
      return sendJson(res, diff);
    }

    if (req.method === "POST" && url.pathname === "/stage") {
      if (req.headers["x-requested-with"] !== "repo-status") {
        return sendText(res, 403, "Forbidden");
      }
      let body: Partial<StageRequest> | null;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        return sendText(res, 400, "Invalid JSON");
      }
      if (!body || typeof body.repo !== "string" || typeof body.file !== "string" || !body.file || typeof body.staged !== "boolean") {
        return sendText(res, 400, "Expected { repo, file: string, staged: boolean }");
      }
      const target = path.resolve(body.repo);
      if (!(await findRepo(target))) {
        return sendText(res, 403, "Not a tracked repo");
      }
      if (!(await changedFiles(target)).some((f) => f.path === body.file)) {
        return sendText(res, 409, `No longer changed: ${body.file}. Reload the file list.`);
      }
      await setFileStaged(target, body.file, body.staged);
      res.writeHead(204);
      return res.end();
    }

    if (req.method === "POST" && url.pathname === "/commit") {
      if (req.headers["x-requested-with"] !== "repo-status") {
        return sendText(res, 403, "Forbidden");
      }
      let body: Partial<CommitRequest> | null;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        return sendText(res, 400, "Invalid JSON");
      }
      const message = typeof body?.message === "string" ? body.message.trim() : "";
      if (typeof body?.repo !== "string" || !message || message.length > 10_000) {
        return sendText(res, 400, "Expected { repo: string, message: string (not empty) }");
      }
      const target = path.resolve(body.repo);
      if (!(await findRepo(target))) {
        return sendText(res, 403, "Not a tracked repo");
      }
      if (!(await changedFiles(target)).some((f) => f.staged)) {
        return sendText(res, 409, "No staged changes to commit.");
      }
      return sendJson(res, await commitStaged(target, message));
    }

    if (req.method === "POST" && url.pathname === "/push") {
      if (req.headers["x-requested-with"] !== "repo-status") {
        return sendText(res, 403, "Forbidden");
      }
      const target = path.resolve(url.searchParams.get("repo") || "");
      if (!(await findRepo(target))) {
        return sendText(res, 403, "Not a tracked repo");
      }
      await pushBranch(target);
      res.writeHead(204);
      return res.end();
    }

    if (req.method === "POST" && url.pathname === "/sync-default-branches") {
      if (req.headers["x-requested-with"] !== "repo-status") {
        return sendText(res, 403, "Forbidden");
      }
      return sendJson(res, await syncDefaultBranches() satisfies SyncResponse);
    }

    sendText(res, 404, "Not found");
  } catch (err) {
    sendText(res, 500, `Server error: ${errorDetails(err)}`);
  }
});

server.listen(PORT, () => console.log(`Tracking repos from ${path.resolve(REPOS_FILE)}
http://localhost:${PORT}`));
startAutoPull();
