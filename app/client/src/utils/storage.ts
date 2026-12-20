// sessionStorage wrappers that never throw (storage can be unavailable or blocked).
// Used only for the filter text and the selected tab, so they survive a manual browser refresh.

export function readSession(key: string): string | null {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export function writeSession(key: string, value: string): void {
  try { sessionStorage.setItem(key, value); } catch { /* storage unavailable */ }
}
