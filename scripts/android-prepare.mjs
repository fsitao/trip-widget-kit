// Prepare the checked-in Android project for the GitHub Actions build.
// 1) Build the self-contained web app into dist/index.html
// 2) Sync web assets and copy the widget data into Android assets

import { copyFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const node = process.execPath;
const capacitorCli = resolve(root, "node_modules", "@capacitor", "cli", "bin", "capacitor");

function run(command, args) {
  const r = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: false
  });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status ?? 1);
}

console.log("\n[1/2] Building web app…");
run(node, ["scripts/build.mjs", "web/trip.json", "dist/index.html"]);

console.log("\n[2/2] Syncing Android assets…");
run(node, [capacitorCli, "sync", "android"]);

const widgetAsset = resolve(root, "android", "app", "src", "main", "assets", "trip-widget.json");
mkdirSync(dirname(widgetAsset), { recursive: true });
copyFileSync(resolve(root, "web", "trip.json"), widgetAsset);
console.log("  ✓ Copied web/trip.json for the Android home-screen widget");
console.log("\n✓ Android assets are ready for the CI build");
