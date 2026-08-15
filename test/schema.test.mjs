// Validate every trip file in data/ against data/trip.schema.json.
//   npm i && node test/schema.test.mjs
// Skipped automatically if ajv is not installed.

import { readFileSync, readdirSync } from "node:fs";
let Ajv, addFormats;
try {
  Ajv = (await import("ajv")).default;
  addFormats = (await import("ajv-formats")).default;
} catch { console.log("ajv not installed — skipping schema tests (npm i)"); process.exit(0); }

const root = new URL("../", import.meta.url);
const schema = JSON.parse(readFileSync(new URL("data/trip.schema.json", root), "utf8"));
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);

const files = readdirSync(new URL("data/", root)).filter(f => f.endsWith(".json") && f !== "trip.schema.json");
let fail = 0;
console.log("\nschema validation");
for (const f of files) {
  const data = JSON.parse(readFileSync(new URL("data/" + f, root), "utf8"));
  if (validate(data)) {
    const items = data.days.reduce((n, d) => n + d.items.length, 0);
    console.log(`  ✓ ${f}  (${data.days.length} days, ${items} items)`);
  } else {
    fail++;
    console.log(`  ✗ ${f}`);
    for (const e of validate.errors.slice(0, 10)) console.log(`      ${e.instancePath || "/"} ${e.message}`);
  }
}
if (!files.length) { console.log("  (no trip files found)"); }
console.log(fail ? `\n${fail} file(s) invalid\n` : "\nall trip files valid\n");
process.exit(fail ? 1 : 0);
