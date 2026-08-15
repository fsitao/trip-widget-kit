// Smoke-test the companion web app in jsdom: every tab renders, no runtime errors,
// and the "now" view resolves correctly at three points in the trip.
//
//   npm i && node test/render.test.mjs
//
// Skipped automatically if jsdom is not installed.

import { readFileSync } from "node:fs";
let JSDOM;
try { ({ JSDOM } = await import("jsdom")); }
catch { console.log("jsdom not installed — skipping render tests (npm i)"); process.exit(0); }

const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("web/index.html", root), "utf8");
const trip = readFileSync(new URL("web/trip.json", root), "utf8");
const seeded = html.replace('<script id="trip-data" type="application/json">{}</script>',
  `<script id="trip-data" type="application/json">${trip}</script>`);

const NOISE = /Not implemented|Could not parse CSS/i;
let pass = 0, fail = 0;
const t = (n, ok, extra = "") => { ok ? (pass++, console.log(`  ✓ ${n}`)) : (fail++, console.log(`  ✗ ${n} ${extra}`)); };

async function boot(fakeNowISO) {
  const errors = [];
  const dom = new JSDOM(seeded, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://example.com/" });
  const w = dom.window;
  w.fetch = async () => { throw new Error("offline"); };   // force inline data + no network weather
  w.scrollTo = () => {};                                   // jsdom stub
  if (fakeNowISO) {                                        // freeze the clock before the app boots
    const Real = w.Date, fixed = new Real(fakeNowISO);
    w.Date = class extends Real {
      constructor(...a) { return a.length ? new Real(...a) : fixed; }
      static now() { return fixed.getTime(); }
      static UTC(...a) { return Real.UTC(...a); }
      static parse(...a) { return Real.parse(...a); }
    };
  }
  dom.virtualConsole.on("jsdomError", e => { if (!NOISE.test(e.message)) errors.push(e.message); });
  await new Promise(r => setTimeout(r, 900));
  // The first paint happens during JSDOM construction, before we can patch Date.
  // Force one more render so the frozen clock is the one that matters.
  if (fakeNowISO && w.go) { w.go("now"); await new Promise(r => setTimeout(r, 120)); }
  return { dom, w, d: w.document, errors };
}

console.log("\nboot & chrome");
{
  const { d, w, errors } = await boot(null);
  t("no runtime errors", errors.length === 0, errors.join(" | "));
  t("six tabs rendered", d.querySelectorAll("#tabs button").length === 6);
  t("variant switcher rendered", d.querySelectorAll("#variants button").length === 2);
  t("title propagated to footer", d.getElementById("trip-title").textContent.includes("金沢"));
  t("clock filled", /^\d{2}:\d{2}$/.test(d.getElementById("clock").textContent));
  w.close();
}

console.log("\nevery tab renders non-trivial content");
{
  const { d, w, errors } = await boot("2026-08-10T13:00:00+09:00");
  for (const tab of ["now", "all", "todo", "food", "move", "lang"]) {
    w.go(tab);
    await new Promise(r => setTimeout(r, 80));
    const n = d.getElementById("view").innerHTML.length;
    t(`tab ${tab} (${n} chars)`, n > 300);
  }
  t("no runtime errors across tabs", errors.length === 0, errors.join(" | "));
  w.close();
}

console.log("\n'now' view resolves the trip phase");
{
  const before = await boot("2026-08-07T12:00:00+09:00");
  t("before the trip → countdown", before.d.getElementById("view").innerHTML.includes("出发倒计时"));
  before.w.close();

  const during = await boot("2026-08-08T17:15:00+09:00");
  const h = during.d.getElementById("view").innerHTML;
  t("mid-trip → shows the current stop", h.includes("主計町茶屋街"));
  t("mid-trip → shows a next step", h.includes("下一步"));
  during.w.close();

  const after = await boot("2026-08-20T09:00:00+09:00");
  t("after the trip → farewell message", after.d.getElementById("view").innerHTML.includes("おつかれさま"));
  after.w.close();
}

console.log("\nvariant switching changes the itinerary");
{
  const { d, w } = await boot("2026-08-12T09:00:00+09:00");
  w.go("all");
  await new Promise(r => setTimeout(r, 80));
  const b = d.getElementById("view").innerHTML;
  d.querySelector('#variants button[data-v="A"]').click();
  await new Promise(r => setTimeout(r, 120));
  const a = d.getElementById("view").innerHTML;
  t("variant A shows 那谷寺", a.includes("那谷寺"));
  t("variant B hides 那谷寺", !b.includes("那谷寺"));
  t("variant B shows 国立工芸館", b.includes("国立工芸館"));
  w.close();
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
