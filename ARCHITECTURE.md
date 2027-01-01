# Front end ↔ back end communication

How the React client ([client/src/](client/src/)) talks to the Node server ([src/server.ts](src/server.ts)), and what the server talks to in turn. Both sides share the JSON types in [src/types.ts](src/types.ts).

## Component overview

```mermaid
flowchart LR
    subgraph Browser["Browser — React client (client-dist/)"]
        App["App<br/>tabs"]
        Repos["ReposPanel<br/>StatsRail · filter · cards"]
        Row["RepoCard<br/>OpenButton · VsPill · PrCell"]
        Dlg["DeleteDialog<br/>DeleteBanner"]
        Clock["ClockPanel<br/>TimeConverter"]
        Poll["useStatus()<br/>poll every 60s"]
        Api["api.ts<br/>getStatus · openRepo · deleteBranches<br/>syncDefaultBranches"]
        App --> Repos
        App --> Clock
        Repos --> Row
        Repos --> Dlg
        Repos --> Poll
        Poll --> Api
        Row --> Api
        Dlg --> Api
    end

    subgraph Server["Node server — src/server.ts (port 3000)"]
        Router["http.createServer<br/>router"]
        Static["sendIndex() / sendAsset()"]
        Load["loadRepos()"]
        Status["repoStatus()<br/>listBranches() · aheadBehind()<br/>isContentMerged() · pushedBranches()"]
        Prs["openPullRequests()<br/>60s cache per repo"]
        Del["deleteBranches()"]
        Sync["syncDefaultBranches()<br/>also on a timer"]
        Open["openInExplorer()<br/>openInVsCode()"]
    end

    subgraph Local["Local machine"]
        ReposJson[("repos.json")]
        Dist[("client-dist/<br/>index.html · assets/")]
        Git["git CLI<br/>(execFile, no shell)"]
        Tracked[("Tracked git repos")]
        Explorer["explorer.exe"]
        Code["cmd.exe /c code"]
        Gh["gh CLI<br/>api graphql --hostname"]
    end

    GitHub[("GitHub / GitHub Enterprise<br/>open pull requests")]

    Browser -- "GET /, /assets/*" --> Router
    Api -- "GET /api/status" --> Router
    Api -- "POST /open?repo=…<br/>POST /open-vscode?repo=…" --> Router
    Api -- "POST /delete-branches<br/>JSON {repo, branches, force}" --> Router

    Api -- "POST /sync-default-branches" --> Router

    Router --> Static
    Router --> Load
    Router --> Status
    Router --> Del
    Router --> Open
    Router --> Sync

    Static --> Dist
    Load --> ReposJson
    Status --> Git
    Status --> Prs
    Prs --> Gh
    Gh --> GitHub
    Del --> Git
    Sync --> Git
    Git --> Tracked
    Open --> Explorer
    Open --> Code
```

In development, `npm run dev:client` runs Vite's dev server instead of serving `client-dist/`. It forwards `/api`, `/open*` and `/delete-branches` to the Node server on 3000, so the browser still makes same-origin calls.

## Endpoints

| Method | Path | Called by | Request | Response |
|---|---|---|---|---|
| GET | `/`, `/index.html` | Browser navigation | – | 200 `client-dist/index.html`, or 503 if the client isn't built |
| GET | `/assets/*` | `<script>` / `<link>` in `index.html` | – | 200 file from `client-dist/assets/`, or 404 |
| GET | `/api/status` | `useStatus()`, on load and every 60s | – | 200 JSON `{ repos: RepoStatus[], sync? }`, or 500 plain text |
| POST | `/open?repo=<path>` | "Open folder" button | header `X-Requested-With: repo-status` | 204, or 403 / 501 |
| POST | `/open-vscode?repo=<path>` | "Open VS Code" button | header `X-Requested-With: repo-status` | 204, or 403 / 501 / 500 |
| POST | `/delete-branches` | `DeleteDialog` | header + JSON `{ repo, branches, force }` | 200 JSON `{ results: [{ name, deleted, error? }] }`, or 400 / 403 |
| POST | `/sync-default-branches` | "Sync default branches" button | header | 200 JSON `{ syncedAt, results: [{ name, branch, outcome, detail }] }`, or 403 / 500 |

Every POST is rejected with 403 unless it carries the `X-Requested-With` header (forces a CORS preflight). Those that name a repo are also rejected unless its path matches an entry in `repos.json`.

## Page load and polling

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (React)
    participant S as server.ts
    participant F as repos.json / client-dist/
    participant G as git
    participant H as gh (GitHub)

    B->>S: GET /
    S->>F: read client-dist/index.html
    S-->>B: 200 HTML shell
    B->>S: GET /assets/index-[hash].js, .css
    S-->>B: static files (cached as immutable)
    B->>B: render App, restore filter + tab from sessionStorage
    loop on mount, then 60s after each load (paused while delete dialog is open)
        B->>S: GET /api/status
        S->>F: loadRepos() — read repos.json
        par each repo
            S->>G: symbolic-ref, log -1, status --porcelain
            S->>G: for-each-ref refs/heads
            S->>G: rev-list --left-right --count default...HEAD
            S->>G: merge-tree --write-tree (per other branch)
            S->>G: for-each-ref refs/remotes/origin
            opt repo has a "remote" and its 60s cache expired
                S->>H: gh api graphql: open PRs (reviews, threads, checks)
            end
        end
        S-->>B: 200 { repos: RepoStatus[] }
        B->>B: re-render table, keeping expanded rows, filter and open tab
    end
    Note over B: every 1s: clocks + "refreshes in Ns" line
```

## Open folder / VS Code

```mermaid
sequenceDiagram
    participant B as Browser (OpenButton)
    participant S as server.ts
    participant OS as explorer.exe / code

    B->>S: POST /open?repo=… (X-Requested-With: repo-status)
    S->>S: check header, Windows, path in repos.json
    alt allowed
        S->>OS: execFile(explorer.exe | cmd.exe /c code, path)
        S-->>B: 204 No Content
    else rejected
        S-->>B: 403 / 501 / 500
        B->>B: button shows "Failed" for 3s
    end
```

## Delete branches

```mermaid
sequenceDiagram
    participant B as Browser (DeleteDialog)
    participant S as server.ts
    participant G as git

    B->>B: open dialog from the RepoStatus already loaded<br/>(merged preselected, unmerged needs "Also delete unmerged")
    Note over B: polling paused while open
    B->>S: POST /delete-branches {repo, branches, force}
    S->>S: validate header, JSON, repo in repos.json
    loop each branch
        S->>G: re-check: exists, not checked out, not default
        S->>G: rev-list / merge-tree (merged?) unless force
        S->>G: branch -D -- name
    end
    S-->>B: 200 { results: [...] }
    B->>B: close dialog, show DeleteBanner
    B->>S: GET /api/status (immediate refresh)
    S-->>B: fresh RepoStatus[]
```
