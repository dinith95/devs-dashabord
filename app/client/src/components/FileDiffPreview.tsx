import { useEffect, useMemo, useState } from "react";
import { DiffModeEnum, DiffView } from "@git-diff-view/react";
import "@git-diff-view/react/styles/diff-view.css";
import type { ChangedFile, DiffComparison, FileDiffResponse } from "../../../src/types";
import { errorMessage, getFileDiff } from "../api";
import { FILE_STATUS, type DiffLayout } from "../utils/changes";
import { SplitViewIcon, UnifiedViewIcon } from "./icons";

const INFO = {
  empty: "No changes in this comparison.",
  binary: "Binary changes cannot be previewed.",
  conflicted: "Resolve the merge conflict before previewing this file.",
  "too-large": "This diff is too large to preview.",
  unsupported: "There are no text lines to preview for this change.",
};

function PatchView({ repo, file, comparison, mode }: {
  repo: string;
  file: string;
  comparison: DiffComparison;
  mode: DiffModeEnum;
}) {
  const [result, setResult] = useState<FileDiffResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => setDark(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    const request = new AbortController();
    void getFileDiff(repo, file, comparison, request.signal).then(
      (diff) => {
        if (!request.signal.aborted) {
          setResult(diff);
        }
      },
      (err) => {
        if (!request.signal.aborted) {
          setError(errorMessage(err));
        }
      },
    );
    return () => request.abort();
  }, [repo, file, comparison]);

  const data = useMemo(() => result?.kind === "text" ? {
    oldFile: { fileName: file },
    newFile: { fileName: file },
    hunks: [result.patch],
  } : null, [file, result]);

  if (error) {
    return <p className="diff-status dlg-error" role="alert">Could not load diff: {error}</p>;
  }
  if (result?.kind !== "text") {
    return <p className="diff-status" role="status">{result ? INFO[result.kind] : "Loading diff..."}</p>;
  }
  return <DiffView data={data ?? undefined} diffViewMode={mode} diffViewTheme={dark ? "dark" : "light"} diffViewWrap />;
}

interface Props {
  repo: string;
  file: ChangedFile;
  revision: number;
  layout: DiffLayout;
  onLayoutChange: (layout: DiffLayout) => void;
}

export default function FileDiffPreview({ repo, file, revision, layout, onLayoutChange }: Props) {
  const [comparison, setComparison] = useState<DiffComparison>(file.staged ? "staged" : "unstaged");
  const selected = file.staged && (comparison === "staged" || !file.unstaged) ? "staged" : "unstaged";
  const st = FILE_STATUS[file.status];
  const caption = selected === "staged"
    ? "Staged: HEAD → index"
    : file.status === "?" ? "Untracked: empty file → working tree" : "Unstaged: index → working tree";
  return (
    <>
      <div className="diff-controls">
        <span className={`fstat ${st.cls}`} title={st.label} role="img" aria-label={st.label}>{st.letter}</span>
        <h3 className="diff-path mono">{file.path}</h3>
        <span className="fnum mono">
          {!!file.added && <span className="plus">+{file.added}</span>}{" "}
          {!!file.removed && <span className="minus">&minus;{file.removed}</span>}
        </span>
        {file.staged && file.unstaged && (
          <div className="seg" role="group" aria-label="Changes to show">
            <button type="button" aria-pressed={selected === "staged"} onClick={() => setComparison("staged")}>Staged</button>
            <button type="button" aria-pressed={selected === "unstaged"} onClick={() => setComparison("unstaged")}>Unstaged</button>
          </div>
        )}
        <div className="seg" role="group" aria-label="Diff layout">
          <button type="button" className="seg-icon" aria-pressed={layout === "split"} aria-label="Split view" title="Split view" onClick={() => onLayoutChange("split")}>
            <SplitViewIcon />
          </button>
          <button type="button" className="seg-icon" aria-pressed={layout === "unified"} aria-label="Unified view" title="Unified view" onClick={() => onLayoutChange("unified")}>
            <UnifiedViewIcon />
          </button>
        </div>
      </div>
      <p className="diff-comparison">{caption}</p>
      <div className="diff-output" role="region" aria-label={`Diff lines for ${file.path}`} tabIndex={0}>
        <PatchView
          key={`${revision}:${selected}`}
          repo={repo}
          file={file.path}
          comparison={selected}
          mode={layout === "split" ? DiffModeEnum.Split : DiffModeEnum.Unified}
        />
      </div>
    </>
  );
}
