// Static client: the React build in client-dist/, resolved relative to the entry script, so it works
// from src/server.ts, dist/server.js and publish/dist/server.js. Only index.html and files inside
// client-dist/assets/ are served.

import type http from "node:http";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { sendText } from "./http.ts";

const CLIENT_DIR = path.join(path.dirname(process.argv[1]), "..", "client-dist");
const CLIENT_INDEX = path.join(CLIENT_DIR, "index.html");
const CLIENT_ASSETS = path.join(CLIENT_DIR, "assets");

const MIME: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

const isMissing = (err: unknown) => (err as { code?: unknown }).code === "ENOENT" || (err as { code?: unknown }).code === "EISDIR";

export async function sendIndex(res: http.ServerResponse): Promise<void> {
  let html: Buffer;
  try {
    html = await readFile(CLIENT_INDEX);
  } catch (err) {
    if (!isMissing(err)) {
      throw err;
    }
    return sendText(res, 503, "The front end is not built. Run `npm run build:client`, or use `npm run dev:client` while developing.");
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
  res.end(html);
}

// Serves one file from client-dist/assets/. The resolved path must stay inside that folder, so
// "..", encoded separators or absolute paths can't reach anything else on disk.
export async function sendAsset(res: http.ServerResponse, pathname: string): Promise<void> {
  const file = path.resolve(CLIENT_ASSETS, "." + pathname.slice("/assets".length));
  const type = MIME[path.extname(file).toLowerCase()];
  if (!file.startsWith(CLIENT_ASSETS + path.sep) || !type) {
    return sendText(res, 404, "Not found");
  }
  let body: Buffer;
  try {
    body = await readFile(file);
  } catch (err) {
    if (isMissing(err)) {
      return sendText(res, 404, "Not found");
    }
    throw err;
  }
  // Vite puts a content hash in asset file names, so they can be cached for good.
  res.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" });
  res.end(body);
}
