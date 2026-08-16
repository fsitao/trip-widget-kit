// Bundle a trip into a single self-contained HTML file.
//
//   node scripts/build.mjs [data/your-trip.json] [dist/index.html]
//
// The output has the trip data inlined, so it works from file://, from an
// AirDrop'd file, from iCloud Drive, and offline on a plane.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const dataDir = new URL("data/", root);

const inArg = process.argv[2];
const outArg = process.argv[3] || "dist/index.html";

const src = inArg
  ? new URL(inArg, root)
  : (() => {
      const f = readdirSync(dataDir).filter(x => x.endsWith(".json") && x !== "trip.schema.json");
      if (!f.length) { console.error("No trip json found in data/"); process.exit(1); }
      return new URL("data/" + f[0], root);
    })();

const trip = JSON.parse(readFileSync(src, "utf8"));
delete trip.$schema;

const html = readFileSync(new URL("web/index.html", root), "utf8");
const out = html.replace(
  '<script id="trip-data" type="application/json">{}</script>',
  `<script id="trip-data" type="application/json">${JSON.stringify(trip)}</script>`
);
if (out === html) { console.error("Could not find the trip-data placeholder in web/index.html"); process.exit(1); }

const outPath = new URL(outArg, root);
const outFile = fileURLToPath(outPath);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, out);

const kb = (Buffer.byteLength(out) / 1024).toFixed(1);
console.log(`✓ ${outArg}  (${kb} KB, self-contained)`);
console.log(`  trip : ${trip.meta.title}`);
console.log(`  days : ${trip.days.length}, items: ${trip.days.reduce((n, d) => n + d.items.length, 0)}`);
