import type { ChangedFile } from "../../../src/types";

export interface DirRow {
  kind: "dir";
  path: string; // full folder path, used as the collapse key
  label: string; // "client/src" when single-child folders are joined
  depth: number;
  open: boolean;
  files: ChangedFile[]; // every changed file below this folder
}

export interface FileRow {
  kind: "file";
  file: ChangedFile;
  name: string;
  depth: number;
}

export type TreeRow = DirRow | FileRow;

interface Node {
  dirs: Map<string, Node>;
  files: ChangedFile[];
}

const leaves = (n: Node): ChangedFile[] => [...n.files, ...[...n.dirs.values()].flatMap(leaves)];

// Flatten the changed files into visible tree rows (folders first, then files, both sorted).
// A folder that holds only one folder is joined with it ("client/src"). Folders listed in
// `closed` hide their contents.
export function buildRows(files: ChangedFile[], closed: ReadonlySet<string>): TreeRow[] {
  const root: Node = { dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = f.path.split("/");
    let n = root;
    for (const seg of parts.slice(0, -1)) {
      let next = n.dirs.get(seg);
      if (!next) {
        next = { dirs: new Map(), files: [] };
        n.dirs.set(seg, next);
      }
      n = next;
    }
    n.files.push(f);
  }

  const rows: TreeRow[] = [];
  const walk = (n: Node, depth: number, prefix: string) => {
    for (const name of [...n.dirs.keys()].sort()) {
      let d = n.dirs.get(name)!;
      let label = name;
      let path = prefix + name;
      while (d.files.length === 0 && d.dirs.size === 1) {
        const [k, child] = [...d.dirs.entries()][0];
        label += "/" + k;
        path += "/" + k;
        d = child;
      }
      const open = !closed.has(path);
      rows.push({ kind: "dir", path, label, depth, open, files: leaves(d) });
      if (open) {
        walk(d, depth + 1, path + "/");
      }
    }
    const sorted = [...n.files].sort((a, b) => a.path.localeCompare(b.path));
    for (const f of sorted) {
      rows.push({ kind: "file", file: f, name: f.path.slice(f.path.lastIndexOf("/") + 1), depth });
    }
  };
  walk(root, 0, "");
  return rows;
}

// Every folder path in the tree, for "Collapse all".
export function allDirPaths(files: ChangedFile[]): string[] {
  const out: string[] = [];
  const open = new Set<string>();
  // buildRows with nothing closed lists every folder row.
  for (const r of buildRows(files, open)) {
    if (r.kind === "dir") {
      out.push(r.path);
    }
  }
  return out;
}
