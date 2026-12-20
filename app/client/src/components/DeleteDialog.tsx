import { useEffect, useMemo, useRef, useState } from "react";
import type { DeleteResult, RepoStatus } from "../../../src/types";
import { deleteBranches, errorMessage } from "../api";
import { isProtected, isSquashMerged, unmergedCount } from "../utils/branches";
import { ago } from "../utils/time";

interface Item {
  name: string;
  locked: string; // reason the branch can't be picked ("Checked out" / "Protected"), or ""
  unmerged: number; // see unmergedCount()
  squash?: boolean;
  when?: string;
}

function buildItems(r: RepoStatus): Item[] {
  const items: Item[] = [];
  if (r.branch) items.push({ name: r.branch, locked: isProtected(r.branch, r.defaultBranch) ? "Protected" : "Checked out", unmerged: 0 });
  for (const b of r.otherBranches ?? []) {
    items.push({ name: b.name, locked: isProtected(b.name, r.defaultBranch) ? "Protected" : "", unmerged: unmergedCount(b), squash: isSquashMerged(b), when: b.lastModified });
  }
  return items.sort((a, b) => Number(!!b.locked) - Number(!!a.locked)); // locked rows first
}

const mergedNames = (items: Item[]) => new Set(items.filter((i) => !i.locked && i.unmerged === 0).map((i) => i.name));

interface Props {
  repo: RepoStatus;
  onClose: () => void;
  onDeleted: (results: DeleteResult[]) => void;
}

// Delete local branches. Merged branches start selected; the default and checked-out branches are shown
// but locked; unmerged ones need the "Also delete unmerged" box. The server re-checks all of this.
export function DeleteDialog({ repo, onClose, onDeleted }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const items = useMemo(() => buildItems(repo), [repo]);
  const [checked, setChecked] = useState(() => mergedNames(items));
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Open as a modal on mount. No close() in the cleanup: React StrictMode remounts in development,
  // and a close event fired by the cleanup would arrive after the remount and dismiss the dialog.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const deletable = items.filter((i) => !i.locked);
  const picked = deletable.filter((i) => checked.has(i.name));
  const unmergedPicked = picked.some((i) => i.unmerged !== 0);
  const hasUnmerged = deletable.some((i) => i.unmerged !== 0);
  const canDelete = !busy && picked.length > 0 && (!unmergedPicked || force);

  const toggle = (name: string, on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(name); else next.delete(name);
      return next;
    });

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const results = await deleteBranches({ repo: repo.path, branches: picked.map((i) => i.name), force });
      ref.current?.close();
      onDeleted(results);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const plural = (n: number) => `${n} branch${n === 1 ? "" : "es"}`;
  return (
    <dialog ref={ref} id="del-dialog" className="dialog" aria-labelledby="del-title" onClose={onClose}>
      <div className="dlg-head">
        <h2 id="del-title">Delete local branches in {repo.name}</h2>
        <p className="mono">{repo.path}</p>
      </div>
      <div className="dlg-body">
        <div className="dlg-tools">
          <span className="sel" aria-live="polite">{picked.length} of {deletable.length} deletable branches selected</span>
          <span>
            <button type="button" className="linkbtn" onClick={() => setChecked(mergedNames(items))}>Select merged</button>
            <button type="button" className="linkbtn" onClick={() => setChecked(new Set())}>Clear</button>
          </span>
        </div>
        <ul className="blist">
          {items.map((i, n) => (
            <li key={i.name} className={i.locked ? "off" : ""}>
              <label>
                <input
                  type="checkbox"
                  id={`del-b${n}`}
                  disabled={!!i.locked}
                  checked={!i.locked && checked.has(i.name)}
                  onChange={(e) => toggle(i.name, e.target.checked)}
                />
                <span className="bn mono">{i.name}</span>
              </label>
              {i.when && <span className="meta">{ago(new Date(i.when))}</span>}
              {i.locked
                ? <span className="pill pill-lock">{i.locked}</span>
                : i.unmerged === 0
                  ? <span className="pill pill-merged">{i.squash ? "Merged (squash)" : "Merged"}</span>
                  : <span className="pill pill-unmerged">{i.unmerged > 0 ? "Has changes not in default" : "Merge status unknown"}</span>}
            </li>
          ))}
        </ul>
        {hasUnmerged && (
          <label className="force">
            <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
            <span><b>Also delete unmerged branches.</b> Uses <span className="mono">git branch -D</span>. Commits that exist only on these branches can be lost.</span>
          </label>
        )}
        {error !== null && <p className="dlg-error" role="alert">Failed: {error}</p>}
      </div>
      <div className="dlg-foot">
        <p className="note">Local branches only. Remote branches are not changed.</p>
        <div className="btns">
          <button type="button" className="btn-plain" onClick={() => ref.current?.close()}>Cancel</button>
          <button type="button" className="btn-solid-danger" disabled={!canDelete} onClick={submit}>
            {busy ? "Deleting..." : picked.length ? `Delete ${plural(picked.length)}` : "Delete branches"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
