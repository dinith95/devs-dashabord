import { useEffect, useState } from "react";
import { errorMessage, openRepo, type OpenTarget } from "../api";
import { CodeIcon, FolderIcon } from "./icons";

const LABELS: Record<OpenTarget, { cls: string; text: string; title: string }> = {
  folder: { cls: "open-folder", text: "Open folder", title: "Open in File Explorer" },
  code: { cls: "open-code", text: "Open VS Code", title: "Open in VS Code" },
};

// "Open folder" / "Open VS Code": asks the server to open the repo path. Shows "Failed" for 3s on error.
export function OpenButton({ repoPath, target }: { repoPath: string; target: OpenTarget }) {
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    if (failure === null) return;
    const id = setTimeout(() => setFailure(null), 3000);
    return () => clearTimeout(id);
  }, [failure]);

  const { cls, text, title } = LABELS[target];
  const onClick = async () => {
    try {
      await openRepo(repoPath, target);
    } catch (err) {
      setFailure(errorMessage(err));
    }
  };
  return (
    <button type="button" className={cls} title={failure !== null ? `Failed: ${failure}` : title} onClick={onClick}>
      {failure !== null ? "Failed" : <>{target === "code" ? <CodeIcon /> : <FolderIcon />}{text}</>}
    </button>
  );
}
