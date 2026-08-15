// Zero-dependency static server for local preview.
//   node scripts/serve.mjs      → http://localhost:8080

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const ROOT = new URL("../web/", import.meta.url);
const PORT = process.env.PORT || 8080;
const MIME = { ".html": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8",
               ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
               ".png": "image/png", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p === "/") p = "/index.html";
  try {
    const buf = await readFile(new URL("." + p, ROOT));
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
    res.end(buf);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("404");
  }
}).listen(PORT, () => console.log(`→ http://localhost:${PORT}`));
