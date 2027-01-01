import type { ChangesResponse, CommitRequest, CommitResponse, DeleteRequest, DeleteResponse, DeleteResult, DiffComparison, FileDiffResponse, StageRequest, StatusResponse, SyncResponse } from "../../src/types";

// The custom header forces a CORS preflight, so other websites can't trigger the POST actions.
const ACTION_HEADERS = { "X-Requested-With": "repo-status" };

async function ensureOk(res: Response): Promise<Response> {
  if (!res.ok) throw new Error((await res.text()) || `${res.status} ${res.statusText}`);
  return res;
}

export async function getStatus(): Promise<StatusResponse> {
  const res = await ensureOk(await fetch("/api/status", { cache: "no-store" }));
  return (await res.json()) as StatusResponse;
}

export type OpenTarget = "folder" | "code";

export async function openRepo(repoPath: string, target: OpenTarget): Promise<void> {
  const endpoint = target === "code" ? "/open-vscode" : "/open";
  await ensureOk(await fetch(`${endpoint}?repo=${encodeURIComponent(repoPath)}`, { method: "POST", headers: ACTION_HEADERS }));
}

export async function deleteBranches(req: DeleteRequest): Promise<DeleteResult[]> {
  const res = await ensureOk(await fetch("/delete-branches", {
    method: "POST",
    headers: { ...ACTION_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(req),
  }));
  return ((await res.json()) as DeleteResponse).results;
}

export async function getChanges(repoPath: string): Promise<ChangesResponse> {
  const res = await ensureOk(await fetch(`/api/changes?repo=${encodeURIComponent(repoPath)}`, { cache: "no-store" }));
  return (await res.json()) as ChangesResponse;
}

export async function getFileDiff(repo: string, file: string, comparison: DiffComparison, signal: AbortSignal): Promise<FileDiffResponse> {
  const query = new URLSearchParams({ repo, file, comparison });
  const res = await ensureOk(await fetch(`/api/changes/diff?${query}`, { cache: "no-store", signal }));
  return (await res.json()) as FileDiffResponse;
}

export async function setFileStaged(req: StageRequest): Promise<void> {
  await ensureOk(await fetch("/stage", {
    method: "POST",
    headers: { ...ACTION_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(req),
  }));
}

export async function commitStaged(req: CommitRequest): Promise<CommitResponse> {
  const res = await ensureOk(await fetch("/commit", {
    method: "POST",
    headers: { ...ACTION_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(req),
  }));
  return (await res.json()) as CommitResponse;
}

export async function pushRepo(repoPath: string): Promise<void> {
  await ensureOk(await fetch(`/push?repo=${encodeURIComponent(repoPath)}`, { method: "POST", headers: ACTION_HEADERS }));
}

// Fetches and fast-forwards every tracked repo's default branch. Resolves when all repos have been tried.
export async function syncDefaultBranches(): Promise<SyncResponse> {
  const res = await ensureOk(await fetch("/sync-default-branches", { method: "POST", headers: ACTION_HEADERS }));
  return (await res.json()) as SyncResponse;
}

export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));
