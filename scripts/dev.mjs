// Builds dist/ and serves it the way GitHub Pages does. Run it again after a
// change. HOST=0.0.0.0 makes it reachable from a phone on the same network,
// and BASE=/probability-puzzles serves the site under a subpath.

import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

import { build } from "./build.mjs";

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "127.0.0.1";
const BASE = (process.env.BASE || "").replace(/\/$/, "");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const dist = await build();

createServer((request, response) => {
  const send = (status, file) => {
    response.writeHead(status, {
      "Content-Type": MIME_TYPES[extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    response.end(readFileSync(file));
  };

  const { pathname } = new URL(request.url, "http://localhost");
  // normalize() on an absolute path cannot climb above its root.
  const path = pathname.startsWith(`${BASE}/`) && normalize(pathname.slice(BASE.length));
  let file = path && join(dist, path);
  if (file && existsSync(file) && statSync(file).isDirectory()) {
    if (!pathname.endsWith("/")) {
      response.writeHead(301, { Location: `${pathname}/` }).end();
      return;
    }
    file = join(file, "index.html");
  }
  if (file && existsSync(file)) send(200, file);
  else send(404, join(dist, "404.html"));
}).listen(PORT, HOST, () => {
  console.log(`Serving dist/ at http://${HOST}:${PORT}${BASE}/`);
});
