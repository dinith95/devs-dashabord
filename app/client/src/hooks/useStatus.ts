import { useCallback, useEffect, useRef, useState } from "react";
import type { RepoStatus, SyncResponse } from "../../../src/types";
import { errorMessage, getStatus } from "../api";

export const POLL_MS = 60_000;

export interface StatusState {
  repos: RepoStatus[] | null; // null until the first successful load
  sync?: SyncResponse; // the last default-branch sync
  error: string | null; // last load error; earlier data is kept
  loadedAt: number; // when the last load finished (0 before the first)
}

// Loads GET /api/status now and every POLL_MS after the last load. While `paused` (the delete dialog
// is open) no poll starts; one that came due in the meantime runs as soon as it is unpaused.
export function useStatus(paused: boolean): StatusState & { refresh: () => Promise<void> } {
  const [state, setState] = useState<StatusState>({ repos: null, error: null, loadedAt: 0 });
  const seq = useRef(0); // drops responses that arrive after a newer request was sent

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const { repos, sync } = await getStatus();
      if (mine === seq.current) {
        setState({ repos, sync, error: null, loadedAt: Date.now() });
      }
    } catch (err) {
      if (mine === seq.current) setState((s) => ({ ...s, error: errorMessage(err), loadedAt: Date.now() }));
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = setTimeout(refresh, Math.max(0, state.loadedAt + POLL_MS - Date.now()));
    return () => clearTimeout(id);
  }, [paused, state.loadedAt, refresh]);

  return { ...state, refresh };
}
