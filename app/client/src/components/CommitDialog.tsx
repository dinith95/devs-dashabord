import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ChangedFile, ChangesResponse, RepoStatus } from "../../../src/types";
import { commitStaged, errorMessage, getChanges, pushRepo, setFileStaged } from "../api";
import { ago } from "../utils/time";
import { allDirPaths, buildRows } from "../utils/fileTree";
import { FILE_STATUS, type DiffLayout } from "../utils/changes";
import {
  BranchIcon, ChevronIcon, CollapseAllIcon, DoneIcon, ExpandAllIcon, FolderIcon, PanelCloseIcon, PanelOpenIcon,
  PushIcon, StageAllIcon, StageIcon, UnstageAllIcon, UnstageIcon,
} from "./icons";
import { IdentityCell } from "./IdentityCell";

const SUMMARY_LIMIT = 72;
const FileDiffPreview = lazy(() => import("./FileDiffPreview"));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

interface Props {
  repo: RepoStatus;
  onClose: () => void; // the dialog was dismissed
  onChanged: () => void; // a commit or push happened: reload the table
}

// Design: design/commit-dialog-redesign/ (file list beside the diff, icon buttons for actions).
export function CommitDialog({ repo, onClose, onChanged }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [changes, setChanges] = useState<ChangesResponse | null>(null);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [diffRevision, setDiffRevision] = useState(0);
  const [diffLayout, setDiffLayout] = useState<DiffLayout>("split");
  const [filesCollapsed, setFilesCollapsed] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(() => new Set()); // collapsed folder paths
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"commit" | "push" | "stage" | null>(null);
  const [stageNotice, setStageNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ sha: string; subject: string } | null>(null);
  const [pushed, setPushed] = useState(false);

  // Open as a modal on mount (no close() in the cleanup: see DeleteDialog).
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
    }
  }, []);

  const load = async () => {
    try {
      const c = await getChanges(repo.path);
      setChanges(c);
      setActivePath((active) => {
        if (c.files.some((f) => f.path === active)) {
          return active;
        }
        return c.files[0]?.path ?? null;
      });
      setDiffRevision((revision) => revision + 1);
      return c;
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  useEffect(() => { void load(); }, [repo.path]); // eslint-disable-line react-hooks/exhaustive-deps

  const files = changes?.files ?? [];
  const activeFile = files.find((f) => f.path === activePath);
  const stagedFiles = files.filter((f) => f.staged);
  const groups = [
    { id: "staged", title: "Staged changes", empty: "Nothing staged yet. Use + on a file to stage it.", staged: true, files: stagedFiles },
    { id: "unstaged", title: "Changes", empty: "No unstaged changes.", staged: false, files: files.filter((f) => !f.staged) },
  ];
  const stagedCount = stagedFiles.length;
  const summary = message.trim();
  const summaryLength = message.split("\n")[0].length;
  const canCommit = busy === null && stagedCount > 0 && summary.length > 0;
  const stagedText = `${plural(stagedCount, "file")} staged`;

  const toggleOpen = (p: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(p)) {
        next.delete(p);
      } else {
        next.add(p);
      }
      return next;
    });

  // Stage or unstage one file, or a whole group (one request per file, in order).
  const changeStaging = async (targets: ChangedFile[], staged: boolean) => {
    if (targets.length === 0) {
      return;
    }
    setBusy("stage");
    setError(null);
    setStageNotice("");
    try {
      for (const file of targets) {
        await setFileStaged({ repo: repo.path, file: file.path, staged });
      }
      if (await load()) {
        const what = targets.length === 1 ? targets[0].path : plural(targets.length, "file");
        setStageNotice(`${staged ? "Staged" : "Unstaged"} ${what}.`);
      }
    } catch (err) {
      setError(errorMessage(err));
      await load();
    } finally {
      setBusy(null);
    }
  };

  const commit = async () => {
    setBusy("commit");
    setError(null);
    try {
      const { sha } = await commitStaged({ repo: repo.path, message });
      setDone({ sha, subject: summary.split("\n")[0] });
      setMessage("");
      setPushed(false);
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const push = async () => {
    setBusy("push");
    setError(null);
    try {
      await pushRepo(repo.path);
      setPushed(true);
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const close = () => ref.current?.close();
  const unpushed = changes?.unpushed ?? 0;
  const lastCommit = changes?.commits[0];
  const pushButton = (changes?.canPush && unpushed > 0) ? (
    <button type="button" className="btn-push" disabled={busy !== null} onClick={push}>
      <PushIcon />{busy === "push" ? "Pushing..." : `Push ${plural(unpushed, "commit")}`}
    </button>
  ) : null;

  const fileList = (
    <div id="commit-review-files" className="review-files">
      <div className="files-toolbar">
        <button type="button" className="icon-btn" aria-label="Hide file list" title="Hide file list" aria-expanded="true" aria-controls="commit-review-files" onClick={() => setFilesCollapsed(true)}>
          <PanelCloseIcon />
        </button>
        <span className="staged-count">{stagedText}</span>
        <span className="grow" />
        <button type="button" className="icon-btn" aria-label="Expand all folders" title="Expand all folders" onClick={() => setClosed(new Set())}>
          <ExpandAllIcon />
        </button>
        <button type="button" className="icon-btn" aria-label="Collapse all folders" title="Collapse all folders" onClick={() => setClosed(new Set(groups.flatMap((g) => allDirPaths(g.files).map((p) => `${g.id}:${p}`))))}>
          <CollapseAllIcon />
        </button>
      </div>
      <div className="files-scroll">
        {groups.map(({ id, title, empty, staged, files: groupFiles }) => {
          const prefix = `${id}:`;
          const closedFolders = new Set([...closed].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)));
          const rows = buildRows(groupFiles, closedFolders);
          const heading = `commit-${id}`;
          const allLabel = staged ? "Unstage all" : "Stage all";
          return (
            <section key={id} className="file-group" aria-labelledby={heading}>
              <div className="file-group-head">
                <h3 id={heading}>{title}</h3>
                <span className="count-pill">{groupFiles.length}</span>
                <span className="grow" />
                {groupFiles.length > 0 && (
                  <button type="button" className="icon-btn" aria-label={allLabel} title={allLabel} disabled={busy !== null} onClick={() => void changeStaging(groupFiles, !staged)}>
                    {staged ? <UnstageAllIcon /> : <StageAllIcon />}
                  </button>
                )}
              </div>
              {groupFiles.length === 0 ? <p className="file-group-empty">{empty}</p> : (
                <ul className="ftree" role="tree" aria-labelledby={heading}>
                  {rows.map((r) => {
                    if (r.kind === "dir") {
                      return (
                        <li key={`d:${r.path}`} role="treeitem" aria-level={r.depth + 1} aria-expanded={r.open}>
                          <div className="frow fdirrow" style={{ paddingLeft: `${0.25 + r.depth * 1.1}rem` }}>
                            <button type="button" className="icon-btn ftoggle" aria-label={`${r.open ? "Collapse" : "Expand"} ${r.label}`} onClick={() => toggleOpen(prefix + r.path)}>
                              <span className={r.open ? "chev open" : "chev"}><ChevronIcon /></span>
                            </button>
                            <FolderIcon />
                            <span className="fdirname mono" title={r.label}>{r.label}</span>
                            <span className="fmeta">{plural(r.files.length, "file")}</span>
                          </div>
                        </li>
                      );
                    }
                    const f = r.file;
                    const st = FILE_STATUS[f.status];
                    const active = f.path === activePath;
                    return (
                      <li key={`f:${f.path}`} role="treeitem" aria-level={r.depth + 1}>
                        <div className={`frow filerow${active ? " active-file" : ""}`} style={{ paddingLeft: `${0.5 + r.depth * 1.1}rem` }}>
                          <span className={`fstat ${st.cls}`} title={st.label} role="img" aria-label={st.label}>{st.letter}</span>
                          <button type="button" className="fname mono preview-file" title={f.path} aria-label={`Preview ${f.path}`} aria-pressed={active} onClick={() => setActivePath(f.path)}>
                            <span>{r.name}</span>
                          </button>
                          <span className="fnum mono">
                            {!!f.added && <span className="plus">+{f.added}</span>}{" "}
                            {!!f.removed && <span className="minus">&minus;{f.removed}</span>}
                          </span>
                          <button
                            type="button"
                            className="icon-btn stage-file"
                            aria-label={`${f.staged ? "Unstage" : "Stage"} ${f.path}`}
                            title={f.staged ? "Unstage file" : "Stage file"}
                            disabled={busy !== null}
                            onClick={() => void changeStaging([f], !f.staged)}
                          >
                            {f.staged ? <UnstageIcon /> : <StageIcon />}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <p className="selection-note">Only staged changes are committed. Select a file name to preview its changes.</p>
    </div>
  );

  return (
    <dialog ref={ref} id="commit-dialog" className="dialog commit-review-dialog" aria-labelledby="commit-title" onClose={onClose}>
      <div className="dlg-head dlg-head-row">
        <div className="dlg-title">
          <h2 id="commit-title">Commit changes in {repo.name}</h2>
          <div className="dlg-sub">
            {changes?.branch && <span className="branch-chip mono"><BranchIcon />{changes.branch}</span>}
            <span className="mono dlg-path">{repo.path}</span>
          </div>
        </div>
        <button type="button" className="icon-close" aria-label="Close" title="Close" onClick={close}>&times;</button>
      </div>

      {done ? (
        <div className="dlg-body commit-done" aria-live="polite">
          <span className="done-mark" aria-hidden="true"><DoneIcon /></span>
          <p className="done-title">Commit created</p>
          <p className="mono done-sub">{done.sha} {done.subject}</p>
          {pushed && <p className="done-sub">Pushed.</p>}
          {error !== null && <p className="dlg-error" role="alert">Failed: {error}</p>}
          <div className="done-btns">
            {!pushed && pushButton}
            {files.length > 0 && <button type="button" className="btn-plain" onClick={() => setDone(null)}>Commit more ({plural(files.length, "file")} left)</button>}
            <button type="button" className="btn-plain" onClick={close}>Close</button>
          </div>
        </div>
      ) : changes === null || files.length === 0 ? (
        <>
          <div className="dlg-body">
            <p className="empty">
              {changes === null ? (error ? `Could not load changes: ${error}` : "Loading…") : "Nothing left to commit."}
            </p>
            {changes !== null && error !== null && <p className="dlg-error" role="alert">Failed: {error}</p>}
          </div>
          <div className="dlg-foot">
            {pushButton ?? <span />}
            <button type="button" className="btn-plain" onClick={close}>Close</button>
          </div>
        </>
      ) : (
        <>
          <div className={`commit-review${filesCollapsed ? " files-collapsed" : ""}`}>
            {filesCollapsed ? (
              <div className="files-rail">
                <button type="button" className="icon-btn" aria-label="Show file list" title="Show file list" aria-expanded="false" onClick={() => setFilesCollapsed(false)}>
                  <PanelOpenIcon />
                </button>
                <span className="count-pill count-pill-accent" title={stagedText}>
                  {stagedCount}<span className="sr-only"> {stagedCount === 1 ? "file" : "files"} staged</span>
                </span>
              </div>
            ) : fileList}
            <section className="commit-diff" aria-label="File diff">
              {activeFile ? (
                <Suspense fallback={<p className="diff-status" role="status">Loading diff viewer...</p>}>
                  <FileDiffPreview
                    key={`${activeFile.staged}:${activeFile.path}`}
                    repo={repo.path}
                    file={activeFile}
                    revision={diffRevision}
                    layout={diffLayout}
                    onLayoutChange={setDiffLayout}
                  />
                </Suspense>
              ) : <p className="diff-status">Select a file to preview its changes.</p>}
            </section>
          </div>
          <span className="sr-only" role="status">{stageNotice}</span>

          <div className="commit-compose">
            <div className="msg-head">
              <label htmlFor="commit-msg">Commit message</label>
              <span className={summaryLength > SUMMARY_LIMIT ? "len over" : "len"}>{summaryLength} / {SUMMARY_LIMIT}</span>
            </div>
            <input
              id="commit-msg"
              type="text"
              className="msg-input"
              autoComplete="off"
              placeholder="Summary, e.g. CPDEVO-4821 Add commit dialog"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canCommit) {
                  e.preventDefault();
                  void commit();
                }
              }}
            />
            {error !== null && <p className="dlg-error" role="alert">Failed: {error}</p>}
            <div className="compose-foot">
              <div className="last-commit">
                {lastCommit ? (
                  <>
                    <span>Last commit</span>
                    <span className="chash mono">{lastCommit.sha}</span>
                    <span className="csubj" title={lastCommit.subject}>{lastCommit.subject}</span>
                    <span className="meta">{ago(new Date(lastCommit.when))}</span>
                  </>
                ) : <span>No commits yet.</span>}
                {changes.canPush
                  ? unpushed > 0
                    ? <span className="pill pill-unmerged">{unpushed} unpushed</span>
                    : <span className="pill pill-merged">Up to date</span>
                  : <span>No origin remote to push to.</span>}
                {pushButton}
              </div>
              <IdentityCell identity={changes.identity} />
              <div className="btns">
                <button type="button" className="btn-plain" onClick={close}>Cancel</button>
                <button
                  type="button"
                  className="btn-solid"
                  disabled={!canCommit}
                  title={stagedCount === 0 ? "Stage at least one file to commit." : summary.length === 0 ? "Write a commit message first." : undefined}
                  onClick={commit}
                >
                  {busy === "commit" ? "Committing..." : stagedCount ? `Commit ${plural(stagedCount, "staged file")}` : "Commit"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
