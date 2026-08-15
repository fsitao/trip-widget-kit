// Lightweight tests for the pure scheduling logic inside widget/trip-widget.js.
// The widget must stay a single file for Scriptable, so we extract the pure
// functions by name and eval them in isolation. No dependencies, no build step.
//
//   node test/timeline.test.mjs

import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const src = readFileSync(new URL("../widget/trip-widget.js", import.meta.url), "utf8");
const trip = JSON.parse(readFileSync(new URL("../data/example-kanazawa-obon-2026.json", import.meta.url), "utf8"));

const PURE = ["partsInTZ", "nowInTZ", "wallMin", "fmtGap", "weekdayJA", "buildTimeline", "resolveState"];
function grab(name) {
  const re = new RegExp(`^function ${name}\\([\\s\\S]*?^}`, "m");
  const m = src.match(re);
  if (!m) throw new Error(`could not extract ${name}()`);
  return m[0];
}
const WEEK = src.match(/^const WEEK_JA = .*$/m)[0];
const sandbox = eval(`(() => { ${WEEK}\n${PURE.map(grab).join("\n")}\n return { ${PURE.join(", ")} }; })()`);
const { wallMin, fmtGap, weekdayJA, buildTimeline, resolveState } = sandbox;

let pass = 0, fail = 0;
const t = (name, fn) => {
  try { fn(); pass++; console.log(`  ✓ ${name}`); }
  catch (e) { fail++; console.log(`  ✗ ${name}\n      ${e.message}`); }
};

console.log("\nwallMin / fmtGap / weekdayJA");
t("wallMin diff equals wall-clock minutes", () => {
  assert.equal(wallMin("2026-08-08", "15:00") - wallMin("2026-08-08", "14:30"), 30);
  assert.equal(wallMin("2026-08-09", "08:30") - wallMin("2026-08-08", "20:00"), 12 * 60 + 30);
});
t("fmtGap formats m / h / d", () => {
  assert.equal(fmtGap(45), "45m");
  assert.equal(fmtGap(90), "1h30m");
  assert.equal(fmtGap(120), "2h");
  assert.equal(fmtGap(60 * 30), "1d6h");
  assert.equal(fmtGap(-5), "0m");
});
t("weekdayJA matches the real calendar", () => {
  assert.equal(weekdayJA("2026-08-08"), "土");
  assert.equal(weekdayJA("2026-08-11"), "火"); // 山の日
  assert.equal(weekdayJA("2026-08-12"), "水");
});

console.log("\nbuildTimeline");
const all = buildTimeline(trip, null);
const varA = buildTimeline(trip, "A");
const varB = buildTimeline(trip, "B");
t("is sorted by start time", () => {
  for (let i = 1; i < all.length; i++) assert.ok(all[i].startMin >= all[i - 1].startMin, `out of order at ${i}`);
});
t("variant filtering keeps 'both' and drops the other variant", () => {
  assert.ok(varA.length > 0 && varB.length > 0);
  assert.ok(varA.every(i => (i.variant || "both") !== "B"));
  assert.ok(varB.every(i => (i.variant || "both") !== "A"));
  assert.ok(varA.length !== all.length, "variant A should be a strict subset");
});
t("every item carries a resolvable day + end >= start", () => {
  for (const i of all) {
    assert.ok(i.day && i.day.date, `missing day on ${i.title}`);
    assert.ok(i.endMin >= i.startMin, `negative duration on ${i.title}`);
  }
});

console.log("\nresolveState");
const tz = trip.meta.timezone;
function stateAt(iso) {
  const RealDate = Date;
  const fixed = new RealDate(iso);
  // freeze "now"
  globalThis.Date = class extends RealDate {
    constructor(...a) { return a.length ? new RealDate(...a) : fixed; }
    static now() { return fixed.getTime(); }
    static UTC(...a) { return RealDate.UTC(...a); }
  };
  try { return resolveState(trip, buildTimeline(trip, "B"), tz); }
  finally { globalThis.Date = RealDate; }
}
t("before the trip → countdown to the first item", () => {
  const st = stateAt("2026-08-07T12:54:00+09:00");
  assert.equal(st.phase, "before");
  assert.ok(st.minsTo > 0);
  assert.equal(st.next.title, "金沢駅 着");
});
t("mid-trip → current item is the one containing now", () => {
  const st = stateAt("2026-08-08T17:15:00+09:00");
  assert.equal(st.phase, "during");
  assert.equal(st.current.title, "主計町茶屋街");
  assert.ok(st.next, "should have a next item");
});
t("in a gap → shows the finished item and flags inGap", () => {
  const st = stateAt("2026-08-08T20:50:00+09:00");
  assert.equal(st.phase, "during");
  assert.equal(st.inGap, true);
  assert.ok(st.next, "next should point at tomorrow's first item");
});
t("after the trip → finished phase", () => {
  const st = stateAt("2026-08-13T09:00:00+09:00");
  assert.equal(st.phase, "after");
});
t("prev / current / next are chronologically ordered", () => {
  const st = stateAt("2026-08-10T13:00:00+09:00");
  if (st.prev && st.current) assert.ok(st.prev.startMin <= st.current.startMin);
  if (st.current && st.next) assert.ok(st.current.startMin <= st.next.startMin);
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
