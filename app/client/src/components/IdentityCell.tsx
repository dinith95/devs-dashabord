import type { GitIdentity } from "../../../src/types";

// Who commits in a repo are attributed to, with where that identity is configured.
// Shown on the repo card and in the commit dialog footer.
export function IdentityCell({ identity }: { identity?: GitIdentity }) {
  if (!identity?.name || !identity.email) {
    return <span className="id-missing" title="Set user.name and user.email in git config; commits will fail">No git user set</span>;
  }
  const initials = identity.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  const repoLevel = identity.source === "repo";
  return (
    <div className="identity" title={`${identity.name} <${identity.email}>`}>
      <span className="avatar" aria-hidden="true">{initials}</span>
      <div className="id-text">
        <div className="id-top"><span className="id-label">Committing as</span><span className="id-name">{identity.name}</span></div>
        <div className="id-email mono">{identity.email}</div>
      </div>
      <span className={repoLevel ? "id-src id-src-repo" : "id-src"}>{repoLevel ? "Repo config" : "Global config"}</span>
    </div>
  );
}
