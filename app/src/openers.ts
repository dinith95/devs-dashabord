// Opens a repo folder in Windows tools (File Explorer, VS Code).

import { execFile } from "node:child_process";

// Opens File Explorer at dir. explorer.exe exits with code 1 even on success, so only a failure
// to spawn it (e.g. ENOENT) counts as an error.
export function openInExplorer(dir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile("explorer.exe", [dir], (err) => {
      if (err && typeof err.code === "string") {
        return reject(err);
      }
      resolve();
    });
  });
}

// Opens dir in VS Code. `code` is a .cmd shim on Windows, so it has to go through cmd.exe; paths
// with cmd metacharacters are refused rather than escaped.
export function openInVsCode(dir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (/[&|<>^%"]/.test(dir)) {
      return reject(new Error("Path contains characters that can't be passed to VS Code"));
    }
    execFile("cmd.exe", ["/d", "/c", "code", dir], (err, _out, stderr) => {
      if (err) {
        return reject(new Error(stderr.trim() || "Could not start VS Code (is `code` on PATH?)"));
      }
      resolve();
    });
  });
}
