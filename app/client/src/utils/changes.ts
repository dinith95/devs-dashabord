import type { ChangedFile } from "../../../src/types";

// The letter chip shown for a changed file in the commit dialog's list and diff header.
export const FILE_STATUS: Record<ChangedFile["status"], { letter: string; label: string; cls: string }> = {
  M: { letter: "M", label: "Modified", cls: "fs-mod" },
  A: { letter: "A", label: "Added", cls: "fs-add" },
  D: { letter: "D", label: "Deleted", cls: "fs-del" },
  "?": { letter: "U", label: "Untracked", cls: "fs-new" },
};

// Diff layout picked in the commit dialog; kept there so it survives switching files.
export type DiffLayout = "split" | "unified";
