// Assembles a self-contained, runnable copy of the app in publish/ (run `npm run build` first;
// `npm run publish:app` does both). The result needs only Node and git: node publish/dist/server.js
// Re-publishing replaces dist/ and client-dist/ but keeps an existing publish/repos.json.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "publish");

// public/ held the old server-rendered front end; remove it from earlier publishes.
rmSync(path.join(out, "public"), { recursive: true, force: true });

for (const dir of ["dist", "client-dist"]) {
  if (!existsSync(path.join(root, dir))) throw new Error(`${dir}/ is missing. Run \`npm run build\` first.`);
  rmSync(path.join(out, dir), { recursive: true, force: true });
  cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
}

mkdirSync(out, { recursive: true });
if (!existsSync(path.join(out, "repos.json"))) {
  cpSync(path.join(root, "repos.json"), path.join(out, "repos.json"));
}

const pkg = { name: "repo-status-app", private: true, scripts: { start: "node dist/server.js" } };
writeFileSync(path.join(out, "package.json"), JSON.stringify(pkg, null, 2) + "\n");

console.log(`Published to ${out}\nRun: node ${path.join(out, "dist", "server.js")}`);
